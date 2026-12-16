import { hash } from "bcryptjs";
import { clearAuthRateLimits } from "./clear-auth-rate-limits";
import { createE2EPrismaClient } from "./prisma";
import { randomUUID } from "node:crypto";
import { testEncryptedMfaSecret } from "./admin-mfa";

/**
 * Creates a separate test administrator per fixture so one-time MFA steps
 * cannot interfere with other parallel browser tests.
 */
export async function ensureAdminForE2E(): Promise<{
  email: string;
  password: string;
}> {
  const baseEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!baseEmail || !password) {
    throw new Error(
      "ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD are required for admin E2E",
    );
  }
  const email = `e2e-admin-${randomUUID()}@test.local`;

  await clearAuthRateLimits();

  const prisma = createE2EPrismaClient();

  try {
    const passwordHash = await hash(password, 12);
    await prisma.user.create({
        data: {
          email,
          passwordHash,
          portal: "admin",
          emailVerified: new Date(),
          preferredLocale: "en",
          name: "Administrator",
          adminMfa: { create: { secretCiphertext: testEncryptedMfaSecret(), version: 1 } },
        },
    });

    return { email, password };
  } finally {
    await prisma.$disconnect();
  }
}
