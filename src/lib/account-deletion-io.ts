import "server-only";
import type { Prisma } from "@/generated/prisma/client";

type WaitResult = "notification_unresolved" | "upload_unresolved" | null;

/** Caller holds the notification privacy barrier; already-started I/O can finish. */
export async function waitForAccountIO(
  tx: Pick<Prisma.TransactionClient, "accountUploadAttempt" | "notificationOutbox">,
  userId: string,
  maxWaitMs = 3_000,
): Promise<WaitResult> {
  const deadline = Date.now() + maxWaitMs;
  const related: Prisma.NotificationOutboxWhereInput = {
    OR: [
      { userId },
      { booking: { is: { OR: [{ clientUserId: userId }, { masseurId: userId }] } } },
      // These old records cannot be safely attributed to any one account.
      // Free-time notices (#386) have no booking but a known recipient: the userId clause covers them.
      { bookingId: null, eventType: { not: "free_time_available" } },
    ],
  };

  for (;;) {
    const [unknownUploads, activeUploads, unknownNotifications, activeNotifications, orphanPending] = await Promise.all([
      tx.accountUploadAttempt.count({ where: { userId, status: "uncertain" } }),
      tx.accountUploadAttempt.count({ where: { userId, status: "processing" } }),
      tx.notificationOutbox.count({ where: { AND: [related, { OR: [
        { status: "uncertain" }, { status: "failed" }, { status: "dead", attemptCount: { gt: 0 }, OR: [
          { deliveryKey: null }, { lastError: null }, { lastError: { notIn: ["event_unavailable", "invalid_payload", "max_retry_age"] } },
        ] },
      ] }] } }),
      tx.notificationOutbox.count({ where: { AND: [related, { status: "processing" }] } }),
      tx.notificationOutbox.count({ where: { bookingId: null, eventType: { not: "free_time_available" }, status: "pending" } }),
    ]);
    if (unknownUploads) return "upload_unresolved";
    if (unknownNotifications || orphanPending) return "notification_unresolved";
    if (!activeUploads && !activeNotifications) return null;
    if (Date.now() >= deadline) return activeUploads ? "upload_unresolved" : "notification_unresolved";
    await new Promise(resolve => setTimeout(resolve, 200));
  }
}
