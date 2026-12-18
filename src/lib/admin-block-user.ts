import "server-only";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { lockClientBookings, lockMasseurBookings } from "@/lib/booking-conflict";
import { SLOT_MS } from "@/lib/booking-constants";
import { isSyntheticClientEmail } from "@/lib/email/verification";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { queueBlockCancellation } from "@/lib/notifications/outbox";
import { prisma } from "@/lib/prisma";

/** Block and cancel all still-future sessions in one transaction. */
export async function blockUserAndCancelSessions(userId: string, actorUserId: string) {
  return prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const found = await tx.user.findUnique({ where: { id: userId }, select: { portal: true } });
    if (!found) return { kind: "not_found" as const };
    if (found.portal !== "client" && found.portal !== "masseur") return { kind: "invalid_portal" as const };
    const portal = found.portal;
    // Same order as account deletion: advisory lock, bookings, then the user row.
    // Booking inserts take a key-share lock on the user while holding the advisory lock.
    if (portal === "client") {
      await lockClientBookings(tx, userId);
      await tx.$queryRaw`SELECT id FROM "Booking" WHERE "clientUserId" = ${userId} ORDER BY id FOR UPDATE`;
    } else {
      await lockMasseurBookings(tx, userId);
      await tx.$queryRaw`SELECT id FROM "Booking" WHERE "masseurId" = ${userId} ORDER BY id FOR UPDATE`;
    }
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const target = await tx.user.findUnique({ where: { id: userId }, select: { blockedAt: true, deletedAt: true, slug: true } });
    if (!target || target.deletedAt) return { kind: "not_found" as const };
    if (target.blockedAt) return { kind: "already" as const };
    const now = new Date();
    const bookings = await tx.booking.findMany({
      where: { ...(portal === "client" ? { clientUserId: userId } : { masseurId: userId }), status: "confirmed", slotStart: { gt: now } },
      select: { id: true, slotStart: true, clientUserId: true, masseurId: true },
      orderBy: { id: "asc" },
    });
    await tx.user.update({ where: { id: userId }, data: { blockedAt: now, passwordChangedAt: now } });
    await tx.session.deleteMany({ where: { userId } });
    let cancelledCount = 0;
    let contactCount = 0;
    for (const booking of bookings) {
      if (!booking.slotStart) continue;
      const cancelled = await tx.booking.updateMany({ where: { id: booking.id, status: "confirmed", slotStart: { gt: now } }, data: { status: "cancelled", cancelledBy: null, cancelledAt: now, cancelReason: null, cancelReasonText: null } });
      if (!cancelled.count) continue;
      cancelledCount++;
      // An occupied slot normally remains in availability; repair missing slots too.
      if (portal === "client") {
        await tx.availabilitySlot.upsert({ where: { masseurId_start: { masseurId: booking.masseurId, start: booking.slotStart } }, create: { masseurId: booking.masseurId, start: booking.slotStart, end: new Date(booking.slotStart.getTime() + SLOT_MS) }, update: {} });
      }
      // Pending messages about an active session must not be sent after cancellation.
      await tx.notificationOutbox.updateMany({ where: { bookingId: booking.id, status: "pending", eventType: { in: ["booking_created", "booking_confirmed", "booking_reminder"] } }, data: { status: "dead", nextAttemptAt: null, lastError: "event_unavailable" } });
      await tx.inAppNotification.deleteMany({ where: { bookingId: booking.id, readAt: null, eventType: { in: ["booking_created", "booking_confirmed", "booking_reminder"] } } });
      const recipientId = portal === "client" ? booking.masseurId : booking.clientUserId;
      const channels: ("email" | "telegram")[] = [];
      if (recipientId) {
        const recipient = await tx.user.findUnique({ where: { id: recipientId }, select: { email: true, emailVerified: true, telegramChatId: true, blockedAt: true, deletedAt: true } });
        if (recipient && !recipient.deletedAt && !recipient.blockedAt) {
          const eventType = portal === "client" ? "booking_cancelled_by_client" : "booking_cancelled_by_masseur";
          const prefs = await tx.notificationPreference.findUnique({ where: { userId_eventType: { userId: recipientId, eventType } }, select: { emailEnabled: true, telegramEnabled: true } });
          const emailOn = prefs?.emailEnabled ?? true;
          // A cancellation is critical: one channel stays on even if both are switched off.
          const telegram = Boolean(recipient.telegramChatId?.trim()) && ((prefs?.telegramEnabled ?? true) || !emailOn);
          if (telegram) channels.push("telegram");
          if (recipient.emailVerified && recipient.email.trim() && !isSyntheticClientEmail(recipient.email) && (emailOn || !telegram)) channels.push("email");
          // Only usable channels are queued, so every unsent row is a real delivery problem.
          await queueBlockCancellation(tx, booking.id, portal, channels);
        }
      }
      if (!channels.length) {
        const deadline = new Date(Math.min(booking.slotStart.getTime(), now.getTime() + 30 * 24 * 60 * 60 * 1000));
        await tx.blockCancellationFollowUp.create({ data: { bookingId: booking.id, contactPortal: portal === "client" ? "masseur" : "client", deadline } });
        contactCount++;
      }
    }
    await writeAdminAuditLog({ actorUserId, action: "user.block", targetUserId: userId, meta: { portal, cancelledCount, contactCount } }, tx);
    return { kind: "blocked" as const, blockedAt: now, portal, slug: target.slug, cancelledCount, contactCount };
  }, { timeout: 60_000 });
}
