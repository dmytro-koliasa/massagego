import "server-only";
import type { Prisma } from "@/generated/prisma/client";

/** Serialize short notification-claim/enqueue transactions with account deletion. */
export async function lockNotificationPrivacy(
  tx: Pick<Prisma.TransactionClient, "$executeRaw">,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(393, 1)`;
}
