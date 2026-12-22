import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { formatDeletedUserLabel } from "@/lib/deleted-user";
import type { NotificationPayload } from "@/lib/notifications/types";

/** Caller holds the notification privacy barrier until its write commits. */
export async function safeNotificationPayload(
  tx: Pick<Prisma.TransactionClient, "booking" | "user">,
  options: { bookingId: string; recipientUserId: string; payload: NotificationPayload },
): Promise<NotificationPayload | null> {
  const [booking, recipient] = await Promise.all([
    tx.booking.findUnique({
      where: { id: options.bookingId },
      select: {
        clientUserId: true, masseurId: true, cancelledBy: true,
        client: { select: { deletedAt: true } },
        masseur: { select: { deletedAt: true } },
      },
    }),
    tx.user.findUnique({ where: { id: options.recipientUserId }, select: { deletedAt: true } }),
  ]);
  if (!booking || !recipient || recipient.deletedAt ||
      (options.recipientUserId !== booking.clientUserId && options.recipientUserId !== booking.masseurId)) return null;

  const { locale, slotStartIso, timeZone, timeZoneLabel, massageType, otherPartyName, cancelReasonKey, appPath } = options.payload;
  const payload: NotificationPayload = { locale, slotStartIso, timeZone, timeZoneLabel, massageType, otherPartyName, cancelReasonKey, appPath };
  if (options.payload.rescheduledFromIso) {
    payload.rescheduledFromIso = options.payload.rescheduledFromIso;
    payload.hourCount = options.payload.hourCount;
  }
  if (booking.client?.deletedAt) {
    payload.clientAddress = null;
    payload.hasClientNote = false;
    if (booking.cancelledBy === "client") payload.cancelReasonText = null;
    if (options.recipientUserId === booking.masseurId) payload.otherPartyName = formatDeletedUserLabel(payload.locale);
  }
  if (booking.masseur.deletedAt) {
    if (booking.cancelledBy === "masseur") payload.cancelReasonText = null;
    if (options.recipientUserId === booking.clientUserId) payload.otherPartyName = formatDeletedUserLabel(payload.locale);
  }
  return payload;
}
