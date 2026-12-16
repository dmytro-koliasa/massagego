import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { decryptMfaSecret, matchingTotpStep, mfaEncryptionKey, recoveryCodeDigest } from "@/lib/admin-mfa/crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitKey } from "@/lib/rate-limit";

export type AdminMfaGrant = { scope: "full" | "enroll" | "recovery"; version: number; issuedAt: number };
const LIMIT = 10;
const WINDOW_MS = 15 * 60_000;

export async function reserveAdminMfaAttempt(userId: string, ip: string): Promise<boolean> {
  const [account, address] = await Promise.all([
    checkRateLimit(rateLimitKey("admin-mfa:account", userId), LIMIT, WINDOW_MS),
    checkRateLimit(rateLimitKey("admin-mfa:ip", ip), LIMIT, WINDOW_MS),
  ]);
  return account.ok && address.ok;
}

function setupDigest(input: string, configured: string | undefined): string | null {
  // Enrollment codes must be generated randomly by the operator, not short passwords.
  if (!configured || configured.length < 32 || configured.length > 256 || input.length > 256) return null;
  const expected = createHash("sha256").update(configured).digest();
  const actual = createHash("sha256").update(input).digest();
  return timingSafeEqual(expected, actual) ? expected.toString("hex") : null;
}

/** Called only after the administrator's password is verified. Never logs factor input. */
export async function authenticateAdminFactor(options: {
  userId: string; ip: string; code: string; replace?: boolean; now?: Date;
}): Promise<AdminMfaGrant | null> {
  const key = mfaEncryptionKey(process.env.ADMIN_MFA_ENCRYPTION_KEY);
  if (!key || options.code.length > 256) return null;
  // Reserve attempts before verification: concurrent guesses cannot all pass a read-only check.
  if (!await reserveAdminMfaAttempt(options.userId, options.ip)) return null;
  const now = options.now ?? new Date();
  try {
    return await prisma.$transaction(async tx => {
      // Serialize factor use, enrollment and recovery with account status changes.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${options.userId} FOR UPDATE`;
      const user = await tx.user.findFirst({ where: { id: options.userId, portal: "admin", deletedAt: null, blockedAt: null }, select: { id: true } });
      if (!user) return null;
      const mfa = await tx.adminMfa.findUnique({ where: { userId: user.id } });
      if (!mfa?.secretCiphertext) {
        const digest = setupDigest(options.code, process.env.ADMIN_MFA_SETUP_CODE);
        if (!digest) { await writeAdminAuditLog({ actorUserId: user.id, action: "admin_mfa_login_failed" }, tx); return null; }
        // The unique digest ensures the setup code is single-use across instances and admins.
        await tx.adminMfaSetupUse.create({ data: { digest } });
        const state = await tx.adminMfa.upsert({
          where: { userId: user.id },
          create: { userId: user.id, version: 1 },
          update: { version: { increment: 1 }, pendingSecretCiphertext: null, pendingExpiresAt: null },
          select: { version: true },
        });
        await writeAdminAuditLog({ actorUserId: user.id, action: "admin_mfa_enrollment_started" }, tx);
        return { scope: "enroll", version: state.version, issuedAt: now.getTime() };
      }
      if (/^\d{6}$/.test(options.code)) {
        const secret = decryptMfaSecret(mfa.secretCiphertext, key);
        const step = matchingTotpStep(secret, options.code, now.getTime());
        if (step !== null && (mfa.lastAcceptedStep === null || BigInt(step) > mfa.lastAcceptedStep)) {
          const updated = await tx.adminMfa.update({ where: { userId: user.id }, data: { lastAcceptedStep: BigInt(step), ...(options.replace ? { version: { increment: 1 }, pendingSecretCiphertext: null, pendingExpiresAt: null } : {}) }, select: { version: true } });
          await writeAdminAuditLog({ actorUserId: user.id, action: options.replace ? "admin_mfa_replacement_started" : "admin_mfa_login_succeeded" }, tx);
          return { scope: options.replace ? "recovery" : "full", version: updated.version, issuedAt: now.getTime() };
        }
      } else {
        const digest = recoveryCodeDigest(options.code);
        if (digest && !options.replace) {
          const used = await tx.adminMfaRecoveryCode.deleteMany({ where: { userId: user.id, digest } });
          if (used.count === 1) {
            const state = await tx.adminMfa.update({ where: { userId: user.id }, data: { version: { increment: 1 }, pendingSecretCiphertext: null, pendingExpiresAt: null }, select: { version: true } });
            await writeAdminAuditLog({ actorUserId: user.id, action: "admin_mfa_recovery_code_used" }, tx);
            return { scope: "recovery", version: state.version, issuedAt: now.getTime() };
          }
        }
      }
      await writeAdminAuditLog({ actorUserId: user.id, action: "admin_mfa_login_failed" }, tx);
      return null;
    });
  } catch (error) {
    // A consumed setup code or failed decryption always fails closed.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
    throw error;
  }
}
