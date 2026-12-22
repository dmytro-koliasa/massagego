import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { NotificationPayload } from "@/lib/notifications/types";
import { renderInAppNotification } from "@/lib/notifications/templates";

function key(parts: string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/**
 * One free-time notice (#386): an in-app row always, plus an email and a Telegram
 * row that follow the recipient's settings at delivery time. The delivery keys
 * include the notice time, so a retried queueing never duplicates a notice. The
 * caller owns the transaction and the privacy lock.
 */
export async function queueFreeTimeNotice(
  tx: Pick<Prisma.TransactionClient, "inAppNotification" | "notificationOutbox">,
  input: {
    subscriptionId: string;
    recipientUserId: string;
    noticeAt: Date;
    payload: NotificationPayload;
  },
): Promise<void> {
  const { subscriptionId, recipientUserId, payload } = input;
  const base = [subscriptionId, "free_time_available", recipientUserId, input.noticeAt.toISOString()];
  const rendered = renderInAppNotification("free_time_available", payload);
  await tx.inAppNotification.upsert({
    where: { deliveryKey: key([...base, "inbox"]) },
    create: {
      userId: recipientUserId,
      bookingId: null,
      eventType: "free_time_available",
      title: rendered.title.slice(0, 200),
      body: rendered.body.slice(0, 1000),
      href: payload.appPath,
      deliveryKey: key([...base, "inbox"]),
    },
    update: {},
    select: { id: true },
  });
  for (const channel of ["email", "telegram"] as const) {
    await tx.notificationOutbox.createMany({
      data: [
        {
          userId: recipientUserId,
          bookingId: null,
          eventType: "free_time_available",
          channel,
          deliveryKey: key([...base, channel]),
          status: "pending",
          nextAttemptAt: new Date(),
          payloadJson: JSON.stringify(payload),
        },
      ],
      skipDuplicates: true,
    });
  }
}
