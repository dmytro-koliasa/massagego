import { createHash, randomBytes } from "crypto";
import { createE2EPrismaClient } from "./prisma";

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function insertToken(identifier: string) {
  const raw = randomBytes(32).toString("hex");
  const prisma = createE2EPrismaClient();
  try {
    await prisma.verificationToken.deleteMany({ where: { identifier } });
    await prisma.verificationToken.create({
      data: {
        identifier,
        token: sha256(raw),
        expires: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
  } finally {
    await prisma.$disconnect();
  }
  return raw;
}

/** Same hash the password-reset mail stores. The raw token is only in the link. */
export function insertPasswordResetToken(userId: string) {
  return insertToken(`password-reset:${userId}`);
}

/** Same hash the verify-email mail stores. */
export function insertEmailVerifyToken(userId: string) {
  return insertToken(`email-verify:${userId}`);
}
