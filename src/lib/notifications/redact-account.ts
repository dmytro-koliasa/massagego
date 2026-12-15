import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { formatDeletedUserLabel } from "@/lib/deleted-user";
import { inAppNotificationHref, renderInAppNotification } from "@/lib/notifications/templates";
import { NOTIFICATION_EVENT_TYPES, type NotificationEventType, type NotificationPayload } from "@/lib/notifications/types";
import { formatTimeZoneOffsetLabel, normalizeTimeZone } from "@/lib/timezone";

/** Caller holds the privacy barrier and the related bookings are locked. */
export async function redactAccountNotifications(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const bookings = await tx.booking.findMany({
    where: { OR: [{ clientUserId: userId }, { masseurId: userId }] },
    select: {
      id: true, slotStart: true, servicePlace: true, cancelReason: true,
      masseur: { select: { timezone: true } },
    },
  });
  if (!bookings.length) return;
  const byId = new Map(bookings.map(booking => [booking.id, booking]));
  const ids = bookings.map(booking => booking.id);

  const outbox = await tx.notificationOutbox.findMany({
    where: { bookingId: { in: ids }, userId: { not: userId } },
    select: { id: true, bookingId: true, eventType: true, status: true, payloadJson: true, user: { select: { preferredLocale: true } } },
  });
  for (const row of outbox) {
    const booking = row.bookingId ? byId.get(row.bookingId) : undefined;
    if (!booking) continue;
    let oldPayload: unknown;
    try { oldPayload = JSON.parse(row.payloadJson); } catch { oldPayload = null; }
    const record = oldPayload && typeof oldPayload === "object" ? oldPayload as Record<string, unknown> : {};
    const locale = record.locale === "uk" || record.locale === "en"
      ? record.locale
      : row.user.preferredLocale === "uk" ? "uk" : "en";
    const oldStart = typeof record.slotStartIso === "string" ? new Date(record.slotStartIso) : null;
    const start = booking.slotStart ?? (oldStart && !Number.isNaN(oldStart.getTime()) ? oldStart : null);
    const knownEvent = (NOTIFICATION_EVENT_TYPES as readonly string[]).includes(row.eventType);
    if (!start || !knownEvent) {
      // A malformed record cannot be rendered safely; retain no old content.
      await tx.notificationOutbox.update({ where: { id: row.id }, data: {
        ...(row.status === "pending" ? { status: "dead" as const, attemptCount: 0, nextAttemptAt: null, leaseExpiresAt: null, lastError: "notification_unrenderable" } : { lastError: null }),
        payloadJson: "{}",
      } });
      continue;
    }
    const event = row.eventType as NotificationEventType;
    const timeZone = normalizeTimeZone(booking.masseur.timezone);
    const payload: NotificationPayload = {
      locale, slotStartIso: start.toISOString(), timeZone,
      timeZoneLabel: formatTimeZoneOffsetLabel(timeZone, start),
      massageType: null, servicePlace: ["home_visit", "private_office", "clinic", "sports_center"].includes(booking.servicePlace) ? booking.servicePlace : null, clientAddress: null,
      hasClientNote: false, otherPartyName: formatDeletedUserLabel(locale),
      cancelReasonKey: booking.cancelReason, cancelReasonText: null,
      appPath: inAppNotificationHref(event, booking.id),
    };
    await tx.notificationOutbox.update({ where: { id: row.id }, data: { payloadJson: JSON.stringify(payload), lastError: null } });
  }

  const inbox = await tx.inAppNotification.findMany({
    where: { bookingId: { in: ids }, userId: { not: userId } },
    select: { id: true, bookingId: true, eventType: true, user: { select: { preferredLocale: true, portal: true } } },
  });
  for (const row of inbox) {
    const booking = row.bookingId ? byId.get(row.bookingId) : undefined;
    if (!booking) continue;
    const locale = row.user.preferredLocale === "uk" ? "uk" : "en";
    const knownEvent = (NOTIFICATION_EVENT_TYPES as readonly string[]).includes(row.eventType);
    if (!booking.slotStart || !knownEvent) {
      await tx.inAppNotification.update({ where: { id: row.id }, data: {
        title: locale === "uk" ? "Сповіщення" : "Notification",
        body: locale === "uk" ? "Дані пов’язаного сеансу оновлено." : "The related session was updated.",
        href: row.user.portal === "masseur" ? "/masseur/dashboard" : "/client/dashboard",
      } });
      continue;
    }
    const event = row.eventType as NotificationEventType;
    const timeZone = normalizeTimeZone(booking.masseur.timezone);
    const payload: NotificationPayload = {
      locale, slotStartIso: booking.slotStart.toISOString(), timeZone,
      timeZoneLabel: formatTimeZoneOffsetLabel(timeZone, booking.slotStart),
      massageType: null, servicePlace: ["home_visit", "private_office", "clinic", "sports_center"].includes(booking.servicePlace) ? booking.servicePlace : null, clientAddress: null,
      hasClientNote: false, otherPartyName: formatDeletedUserLabel(locale),
      cancelReasonKey: booking.cancelReason, cancelReasonText: null,
      appPath: inAppNotificationHref(event, booking.id),
    };
    const rendered = renderInAppNotification(event, payload);
    await tx.inAppNotification.update({ where: { id: row.id }, data: {
      title: rendered.title.slice(0, 200), body: rendered.body.slice(0, 1000), href: payload.appPath,
    } });
  }
}
