import { compare } from "bcryptjs";
import { NextResponse } from "next/server";
import { auth } from "@/auth/admin";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { reserveAdminMfaAttempt } from "@/lib/admin-mfa/authenticate";
import { createRecoveryCodes, decryptMfaSecret, matchingTotpStep, mfaEncryptionKey, recoveryCodeDigest } from "@/lib/admin-mfa/crypto";
import { readMfaJson } from "@/lib/admin-mfa/request";
import { withSafeRoute } from "@/lib/http/safe-route";
import { getClientIp } from "@/lib/request-ip";
import { prisma } from "@/lib/prisma";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export async function POST(request: Request) {
  return withSafeRoute("POST /api/admin/mfa/recovery-codes", async () => {
    const session = await auth();
    const user = session?.user;
    const key = mfaEncryptionKey(process.env.ADMIN_MFA_ENCRYPTION_KEY);
    if (!key || !user?.id || user.portal !== "admin" || user.adminMfaScope !== "full" || typeof user.adminMfaVersion !== "number") return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
    const body = await readMfaJson(request);
    if (!body) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
    if (typeof body?.password !== "string" || body.password.length < 1 || body.password.length > 256 || typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) return NextResponse.json({ error: "invalid_input" }, { status: 400, headers });
    if (!await reserveAdminMfaAttempt(user.id, getClientIp(request))) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers });
    const codes = createRecoveryCodes();
    const ok = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const account = await tx.user.findFirst({ where: { id: user.id, portal: "admin", deletedAt: null, blockedAt: null }, select: { passwordHash: true } });
      const state = await tx.adminMfa.findUnique({ where: { userId: user.id } });
      if (!account?.passwordHash || !state?.secretCiphertext || state.version !== user.adminMfaVersion || !await compare(body.password as string, account.passwordHash)) return false;
      const step = matchingTotpStep(decryptMfaSecret(state.secretCiphertext, key), body.code as string, Date.now());
      if (step === null || (state.lastAcceptedStep !== null && BigInt(step) <= state.lastAcceptedStep)) return false;
      await tx.adminMfa.update({ where: { userId: user.id }, data: { lastAcceptedStep: BigInt(step) } });
      await tx.adminMfaRecoveryCode.deleteMany({ where: { userId: user.id } });
      await tx.adminMfaRecoveryCode.createMany({ data: codes.map(code => ({ userId: user.id, digest: recoveryCodeDigest(code)! })) });
      await writeAdminAuditLog({ actorUserId: user.id, action: "admin_mfa_recovery_codes_rotated" }, tx);
      return true;
    });
    if (!ok) { await writeAdminAuditLog({ actorUserId: user.id, action: "admin_mfa_recovery_codes_failed" }); return NextResponse.json({ error: "invalid_credentials" }, { status: 403, headers }); }
    return NextResponse.json({ recoveryCodes: codes }, { headers });
  });
}
