import { createHash } from "node:crypto";
import { createPrismaClient } from "../src/lib/create-prisma-client";

// Run only in an owner-controlled server environment, never from an HTTP handler.
// A fresh random setup code must already be provisioned in the app environment.
async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const adminId = process.env.ADMIN_MFA_RESET_ADMIN_ID;
  const setupCode = process.env.ADMIN_MFA_SETUP_CODE;
  if (!databaseUrl || !adminId || !setupCode || setupCode.length < 32 || setupCode.length > 256 || process.env.ADMIN_MFA_RESET_CONFIRM !== "RESET") throw new Error("Owner reset configuration is incomplete");
  const digest = createHash("sha256").update(setupCode).digest("hex");
  const db = createPrismaClient(databaseUrl);
  try {
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${adminId} FOR UPDATE`;
      const user = await tx.user.findFirst({ where: { id: adminId, portal: "admin", blockedAt: null, deletedAt: null }, select: { id: true } });
      const previousUse = await tx.adminMfaSetupUse.findUnique({ where: { digest } });
      const state = await tx.adminMfa.findUnique({ where: { userId: adminId }, select: { userId: true } });
      if (!user || !state || previousUse) throw new Error("Owner reset unavailable or setup code already used");
      await tx.adminMfa.update({ where: { userId: adminId }, data: { secretCiphertext: null, pendingSecretCiphertext: null, pendingExpiresAt: null, lastAcceptedStep: null, version: { increment: 1 } } });
      await tx.adminMfaRecoveryCode.deleteMany({ where: { userId: adminId } });
      await tx.adminAuditLog.create({ data: { actorUserId: adminId, action: "admin_mfa_owner_reset", metaJson: JSON.stringify({ operator: "owner_server" }) } });
    });
    process.stdout.write("Administrator MFA reset completed. Enroll again with the new setup code.\n");
  } finally { await db.$disconnect(); }
}

main().catch(() => { process.stderr.write("Administrator MFA reset failed. Check the protected configuration and audit records.\n"); process.exitCode = 1; });
