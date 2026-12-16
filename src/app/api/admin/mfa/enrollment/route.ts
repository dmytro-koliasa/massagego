import { NextResponse } from "next/server";
import { auth } from "@/auth/admin";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { reserveAdminMfaAttempt } from "@/lib/admin-mfa/authenticate";
import { createRecoveryCodes, decryptMfaSecret, encodeBase32, encryptMfaSecret, enrollmentUri, matchingTotpStep, mfaEncryptionKey, newMfaSecret, recoveryCodeDigest } from "@/lib/admin-mfa/crypto";
import { readMfaJson } from "@/lib/admin-mfa/request";
import { withSafeRoute } from "@/lib/http/safe-route";
import { getClientIp } from "@/lib/request-ip";
import { prisma } from "@/lib/prisma";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export async function POST(request: Request) {
  return withSafeRoute("POST /api/admin/mfa/enrollment", async () => {
    const session = await auth();
    const user = session?.user;
    const key = mfaEncryptionKey(process.env.ADMIN_MFA_ENCRYPTION_KEY);
    if (!key || user?.portal !== "admin" || !user.id || typeof user.adminMfaVersion !== "number" || !["enroll", "recovery"].includes(user.adminMfaScope ?? "")) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
    const body = await readMfaJson(request);
    if (!body) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
    if (body?.action !== "start" && body?.action !== "confirm") return NextResponse.json({ error: "invalid_input" }, { status: 400, headers });
    if (!await reserveAdminMfaAttempt(user.id, getClientIp(request))) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers });
    if (body.action === "start") {
      if (!user.email) return NextResponse.json({ error: "unavailable" }, { status: 403, headers });
      const secret = newMfaSecret();
      const ciphertext = encryptMfaSecret(secret, key);
      const updated = await prisma.adminMfa.updateMany({ where: { userId: user.id, version: user.adminMfaVersion, secretCiphertext: user.adminMfaScope === "enroll" ? null : { not: null }, user: { portal: "admin", deletedAt: null, blockedAt: null } }, data: { pendingSecretCiphertext: ciphertext, pendingExpiresAt: new Date(Date.now() + 10 * 60_000) } });
      if (updated.count !== 1) return NextResponse.json({ error: "unavailable" }, { status: 403, headers });
      return NextResponse.json({ secret: encodeBase32(secret), uri: enrollmentUri(secret, user.email) }, { headers });
    }
    if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) return NextResponse.json({ error: "invalid_input" }, { status: 400, headers });
    const now = new Date();
    const codes = createRecoveryCodes();
    const ok = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const active = await tx.user.findFirst({ where: { id: user.id, portal: "admin", deletedAt: null, blockedAt: null }, select: { id: true } });
      const state = await tx.adminMfa.findUnique({ where: { userId: user.id } });
      if (!active || !state || state.version !== user.adminMfaVersion || !state.pendingSecretCiphertext || !state.pendingExpiresAt || state.pendingExpiresAt <= now || (user.adminMfaScope === "enroll" && state.secretCiphertext !== null)) return false;
      const secret = decryptMfaSecret(state.pendingSecretCiphertext, key);
      const step = matchingTotpStep(secret, body.code as string, now.getTime());
      if (step === null) { await writeAdminAuditLog({ actorUserId: user.id, action: "admin_mfa_enrollment_failed" }, tx); return false; }
      await tx.adminMfa.update({ where: { userId: user.id }, data: { secretCiphertext: state.pendingSecretCiphertext, pendingSecretCiphertext: null, pendingExpiresAt: null, lastAcceptedStep: BigInt(step), version: { increment: 1 } } });
      await tx.adminMfaRecoveryCode.deleteMany({ where: { userId: user.id } });
      await tx.adminMfaRecoveryCode.createMany({ data: codes.map(code => ({ userId: user.id, digest: recoveryCodeDigest(code)! })) });
      await writeAdminAuditLog({ actorUserId: user.id, action: user.adminMfaScope === "enroll" ? "admin_mfa_enabled" : "admin_mfa_replaced" }, tx);
      return true;
    });
    if (!ok) return NextResponse.json({ error: "invalid_code" }, { status: 400, headers });
    return NextResponse.json({ recoveryCodes: codes }, { headers });
  });
}
