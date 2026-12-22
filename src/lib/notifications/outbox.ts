import "server-only";
import { z } from "zod";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { logRouteError } from "@/lib/http/route-error";
import {
  isBookingDueForReminder,
  resolveReminderHours,
} from "@/lib/booking-reminder";
import { sendEmail } from "@/lib/email/sender";
import { isSyntheticClientEmail } from "@/lib/email/verification";
import {
  isEmailNotificationEnabled,
  isTelegramNotificationEnabled,
} from "@/lib/notifications/prefs";
import { createInAppNotification } from "@/lib/notifications/inbox";
import { notificationPartyName } from "@/lib/notifications/party-name";
import { isPastRetryWindow, nextRetryAt } from "@/lib/notifications/retry";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { safeNotificationPayload } from "@/lib/notifications/privacy-payload";
import {
  renderNotificationEmail,
  renderNotificationTelegram,
  inAppNotificationHref,
} from "@/lib/notifications/templates";
import type {
  NotificationEventType,
  NotificationPayload,
} from "@/lib/notifications/types";
import { displayBookingClientName } from "@/lib/deleted-user";
import { prisma } from "@/lib/prisma";
import { sendTelegramMessage } from "@/lib/telegram/api";
import { formatTimeZoneOffsetLabel, normalizeTimeZone } from "@/lib/timezone";

function appOrigin(): string {
  return (
    process.env.AUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "http://localhost:3000"
  );
}

function displayName(
  user: {
    id?: string;
    name?: string | null;
    email?: string | null;
    deletedAt?: Date | null;
  },
  locale: "en" | "uk",
): string {
  return notificationPartyName(user, locale);
}

function truncateError(message: string): string {
  return message.slice(0, 500);
}

/** After this time an unfinished attempt requires verification. */
export const OUTBOX_LEASE_MS = 2 * 60 * 1000;

/**
 * Completion writes apply only to the original lease, including a late
 * confirmed result after the attempt was marked uncertain.
 */
async function markDead(
  id: string,
  attemptCount: number,
  lastError: string,
  leaseExpiresAt: Date,
): Promise<boolean> {
  const result = await prisma.notificationOutbox.updateMany({
    where: { id, status: { in: ["processing", "uncertain"] }, leaseExpiresAt },
    data: {
      status: "dead",
      lastError: truncateError(lastError),
      attemptCount,
      nextAttemptAt: null,
      leaseExpiresAt: null,
    },
  });
  return result.count === 1;
}

async function markUncertain(
  id: string,
  attemptCount: number,
  leaseExpiresAt: Date,
): Promise<boolean> {
  const result = await prisma.notificationOutbox.updateMany({
    where: { id, status: { in: ["processing", "uncertain"] }, leaseExpiresAt },
    data: {
      status: "uncertain",
      attemptCount,
      lastError: "delivery_unconfirmed",
      nextAttemptAt: null,
      leaseExpiresAt: null,
    },
  });
  return result.count === 1;
}

async function markSent(
  id: string,
  attemptCount: number,
  sentAt: Date,
  leaseExpiresAt: Date,
): Promise<boolean> {
  const result = await prisma.notificationOutbox.updateMany({
    where: { id, status: { in: ["processing", "uncertain"] }, leaseExpiresAt },
    data: {
      status: "sent",
      sentAt,
      attemptCount,
      nextAttemptAt: null,
      leaseExpiresAt: null,
      lastError: null,
    },
  });
  return result.count === 1;
}

/**
 * Atomically claim a due outbox row for delivery.
 * Returns the lease expiry this worker wrote, or null when another worker
 * already holds a live lease (#80 / #136).
 */
export async function claimOutboxDelivery(
  id: string,
  now = new Date(),
): Promise<Date | null> {
  const leaseExpiresAt = new Date(now.getTime() + OUTBOX_LEASE_MS);
  const result = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    return tx.notificationOutbox.updateMany({
      where: {
        id,
        status: "pending",
        OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
      },
      data: { status: "processing", leaseExpiresAt },
    });
  });
  return result.count === 1 ? leaseExpiresAt : null;
}

async function withDeliveryTimeout<T extends { ok: boolean }>(delivery: Promise<T>): Promise<T | { ok: false; error: "delivery_unconfirmed" }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([delivery, new Promise<{ ok: false; error: "delivery_unconfirmed" }>((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, error: "delivery_unconfirmed" }), 15_000);
    })]);
  } catch {
    return { ok: false, error: "delivery_unconfirmed" };
  } finally { if (timer) clearTimeout(timer); }
}

async function scheduleConfirmedNonDelivery(id: string, attemptCount: number, leaseExpiresAt: Date): Promise<void> {
  await prisma.notificationOutbox.updateMany({
    where: { id, status: "processing", leaseExpiresAt },
    data: { status: "pending", attemptCount, leaseExpiresAt: null, nextAttemptAt: nextRetryAt(attemptCount), lastError: "provider_unavailable" },
  });
}

async function deferDisabledChannel(id: string, leaseExpiresAt: Date): Promise<void> {
  await prisma.notificationOutbox.updateMany({
    where: { id, status: "processing", leaseExpiresAt },
    data: { status: "pending", leaseExpiresAt: null, nextAttemptAt: new Date(Date.now() + 60_000), lastError: null },
  });
}

async function isStillDeliverable(row: { bookingId: string | null; userId: string; eventType: NotificationEventType; createdAt: Date }): Promise<boolean> {
  if (isPastRetryWindow(row.createdAt, new Date())) return false;
  const recipient = await prisma.user.findUnique({ where: { id: row.userId }, select: { blockedAt: true, deletedAt: true } });
  if (!recipient || recipient.blockedAt || recipient.deletedAt) return false;
  if (!["booking_created", "booking_confirmed", "booking_reminder"].includes(row.eventType)) return true;
  if (!row.bookingId) return false;
  const booking = await prisma.booking.findUnique({ where: { id: row.bookingId }, select: { status: true, slotStart: true, clientUserId: true, masseurId: true } });
  return Boolean(booking && booking.status === "confirmed" && booking.slotStart && booking.slotStart > new Date() && (row.eventType === "booking_created" ? booking.masseurId === row.userId : booking.clientUserId === row.userId));
}

/**
 * Deliver one outbox row after an exclusive claim.
 * Expired claims and ambiguous failures require verification, never an
 * automatic retry. Completion writes are fenced to this worker's lease.
 */
export async function deliverOutboxRow(id: string): Promise<void> {
  const now = new Date();
  const leaseExpiresAt = await claimOutboxDelivery(id, now);
  if (!leaseExpiresAt) return;

  const row = await prisma.notificationOutbox.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          email: true,
          emailVerified: true,
          telegramChatId: true,
        },
      },
    },
  });
  if (!row) return;
  if (row.status === "sent" || row.status === "dead") return;

  if (isPastRetryWindow(row.createdAt, now)) {
    await markDead(id, row.attemptCount, "max_retry_age", leaseExpiresAt);
    return;
  }

  let payload: NotificationPayload;
  try {
    const parsed = z.object({
      locale: z.enum(["en", "uk"]), slotStartIso: z.iso.datetime(),
      timeZone: z.string().min(1), timeZoneLabel: z.string(),
      massageType: z.string().nullable(), otherPartyName: z.string(),
      cancelReasonKey: z.string().nullable().optional(), appPath: z.string(),
      rescheduledFromIso: z.iso.datetime().nullable().optional(),
      hourCount: z.number().int().min(1).max(24).optional(),
      windows: z.array(z.object({ start: z.iso.datetime(), hours: z.number().int().min(1).max(24) })).max(5).optional(),
    }).parse(JSON.parse(row.payloadJson));
    // The free-time notice names its own page and week; nothing else may be linked.
    if (row.eventType === "free_time_available" && !/^\/client\/masseur\/[A-Za-z0-9._~%-]+(\?week=\d{4}-\d{2}-\d{2})?$/.test(parsed.appPath)) throw new Error("invalid_path");
    new Intl.DateTimeFormat("en", { timeZone: parsed.timeZone });
    payload = { ...parsed, appPath: row.eventType === "free_time_available" ? parsed.appPath : inAppNotificationHref(row.eventType as NotificationEventType, row.bookingId) };
  } catch {
    await markDead(id, row.attemptCount, "invalid_payload", leaseExpiresAt);
    return;
  }

  // Legacy rows predate delivery keys. Keep every row, but only the earliest
  // potentially delivered/pending copy may reach a provider.
  if (row.bookingId && !row.deliveryKey) {
    const possiblyDelivered = await prisma.notificationOutbox.findFirst({
      where: {
        id: { not: row.id }, bookingId: row.bookingId, userId: row.userId, eventType: row.eventType, channel: row.channel, deliveryKey: null,
        OR: [{ status: { in: ["sent", "uncertain", "failed"] } }, { status: { in: ["processing", "dead"] }, attemptCount: { gt: 0 } }],
      }, select: { id: true },
    });
    if (possiblyDelivered) {
      await markDead(id, row.attemptCount, "duplicate_legacy", leaseExpiresAt);
      return;
    }
    const canonical = await prisma.notificationOutbox.findFirst({
      where: {
        bookingId: row.bookingId, userId: row.userId, eventType: row.eventType, channel: row.channel, deliveryKey: null,
        OR: [{ status: { in: ["pending", "processing", "sent", "uncertain", "failed"] } }, { status: "dead", attemptCount: { gt: 0 } }],
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true },
    });
    if (canonical && canonical.id !== row.id) {
      await markDead(id, row.attemptCount, "duplicate_legacy", leaseExpiresAt);
      return;
    }
  }

  const eventType = row.eventType as NotificationEventType;
  if (!(await isStillDeliverable({ bookingId: row.bookingId, userId: row.userId, eventType, createdAt: row.createdAt }))) {
    await markDead(id, row.attemptCount, "event_unavailable", leaseExpiresAt);
    return;
  }
  const enabled = row.channel === "telegram"
    ? await isTelegramNotificationEnabled(row.userId, eventType)
    : await isEmailNotificationEnabled(row.userId, eventType);
  if (!enabled) {
    await deferDisabledChannel(id, leaseExpiresAt);
    return;
  }

  if (row.channel === "telegram") {
    const chatId = row.user.telegramChatId?.trim();
    if (!chatId) {
      await deferDisabledChannel(id, leaseExpiresAt);
      return;
    }
    const rendered = renderNotificationTelegram(
      row.eventType as NotificationEventType,
      payload,
      appOrigin(),
    );
    if (!(await isStillDeliverable({ bookingId: row.bookingId, userId: row.userId, eventType, createdAt: row.createdAt }))) {
      await markDead(id, row.attemptCount, "event_unavailable", leaseExpiresAt);
      return;
    }
    const result = await withDeliveryTimeout(sendTelegramMessage({
      chatId,
      text: rendered.text,
    }));
    if (result.ok) {
      await markSent(id, row.attemptCount + 1, now, leaseExpiresAt);
      return;
    }
    if (result.error === "telegram_not_configured" || ("definitelyNotSent" in result && result.definitelyNotSent === true)) {
      await scheduleConfirmedNonDelivery(id, row.attemptCount + 1, leaseExpiresAt);
      return;
    }
    await markUncertain(
      id,
      row.attemptCount + 1,
      leaseExpiresAt,
    );
    return;
  }

  const email = row.user.email?.trim() ?? "";
  if (!row.user.emailVerified || !email || isSyntheticClientEmail(email)) {
    await deferDisabledChannel(id, leaseExpiresAt);
    return;
  }

  const rendered = renderNotificationEmail(
    row.eventType as NotificationEventType,
    payload,
    appOrigin(),
  );
  if (!(await isStillDeliverable({ bookingId: row.bookingId, userId: row.userId, eventType, createdAt: row.createdAt }))) {
    await markDead(id, row.attemptCount, "event_unavailable", leaseExpiresAt);
    return;
  }
  const result = await withDeliveryTimeout(sendEmail({
    to: email,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  }));

  if (result.ok) {
    await markSent(id, row.attemptCount + 1, now, leaseExpiresAt);
    return;
  }

  if (result.error === "email_not_configured" || ("definitelyNotSent" in result && result.definitelyNotSent === true)) {
    await scheduleConfirmedNonDelivery(id, row.attemptCount + 1, leaseExpiresAt);
    return;
  }

  await markUncertain(
    id,
    row.attemptCount + 1,
    leaseExpiresAt,
  );
}

type QueueOptions = {
  recipientUserId: string; bookingId: string; eventType: NotificationEventType; payload: NotificationPayload;
};

function notificationKey(options: QueueOptions, channel: "email" | "telegram" | "inbox"): string {
  return createHash("sha256").update(JSON.stringify([options.bookingId, options.eventType, options.recipientUserId, channel])).digest("hex");
}

/** Caller owns the privacy lock and transaction; never performs network I/O. */
async function queueChannels(tx: Prisma.TransactionClient, options: QueueOptions, required = false, channels: readonly ("email" | "telegram")[] = ["email", "telegram"]): Promise<void> {
  const payload = await safeNotificationPayload(tx, options);
  if (!payload) {
    if (required) throw new Error("notification_recipient_unavailable");
    return;
  }
  payload.appPath = inAppNotificationHref(options.eventType, options.bookingId);
  const oldInbox = await tx.inAppNotification.findFirst({ where: { userId: options.recipientUserId, bookingId: options.bookingId, eventType: options.eventType, deliveryKey: null }, select: { id: true } });
  if (!oldInbox) await createInAppNotification({ ...options, payload, deliveryKey: notificationKey(options, "inbox") }, tx);
  for (const channel of channels) {
    const old = await tx.notificationOutbox.findFirst({ where: { userId: options.recipientUserId, bookingId: options.bookingId, eventType: options.eventType, channel, deliveryKey: null }, select: { id: true } });
    if (old) continue;
    await tx.notificationOutbox.createMany({ data: [{
      userId: options.recipientUserId, bookingId: options.bookingId, eventType: options.eventType, channel,
      deliveryKey: notificationKey(options, channel), status: "pending", nextAttemptAt: new Date(), payloadJson: JSON.stringify(payload),
    }], skipDuplicates: true });
  }
}

export async function processNotificationOutbox(
  limit = 50,
): Promise<{ processed: number; remindersEnqueued: number }> {
  const reminders = await processDueBookingReminders();
  const now = new Date();
  // Legacy errors and abandoned leases may already have reached a provider.
  // Keep them for an administrator instead of retrying or deleting them.
  const ambiguous = await prisma.notificationOutbox.findMany({
    where: {
      OR: [
        { status: "failed" },
        { status: "dead", attemptCount: { gt: 0 }, OR: [{ deliveryKey: null }, { lastError: null }, { lastError: { notIn: ["event_unavailable", "invalid_payload", "max_retry_age"] } }] },
        { status: "processing", OR: [{ leaseExpiresAt: null }, { leaseExpiresAt: { lt: now } }] },
      ],
    },
    select: { id: true },
    take: Math.min(Math.max(limit, 1), 500),
    orderBy: { updatedAt: "asc" },
  });
  if (ambiguous.length) {
    await prisma.notificationOutbox.updateMany({
      where: {
        id: { in: ambiguous.map(row => row.id) },
        OR: [
          { status: "failed" },
          { status: "dead", attemptCount: { gt: 0 }, OR: [{ deliveryKey: null }, { lastError: null }, { lastError: { notIn: ["event_unavailable", "invalid_payload", "max_retry_age"] } }] },
        ],
      },
      data: { status: "uncertain", nextAttemptAt: null, leaseExpiresAt: null, lastError: "delivery_unconfirmed" },
    });
    await prisma.notificationOutbox.updateMany({
      where: {
        id: { in: ambiguous.map(row => row.id) },
        status: "processing",
        OR: [{ leaseExpiresAt: null }, { leaseExpiresAt: { lt: now } }],
      },
      // Keep the lease token so this exact worker can report a late result.
      data: { status: "uncertain", nextAttemptAt: null, lastError: "delivery_unconfirmed" },
    });
  }
  const deadline = Date.now() + 15_000;
  const batchSize = Math.min(Math.max(limit, 1), 500);
  let processed = 0;
  while (Date.now() < deadline) {
    const due = await prisma.notificationOutbox.findMany({
      where: { status: "pending", OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: batchSize, select: { id: true },
    });
    if (!due.length) break;
    for (let offset = 0; offset < due.length && Date.now() < deadline; offset += 5) {
      const batch = due.slice(offset, offset + 5);
      await Promise.all(batch.map(row => deliverOutboxRow(row.id)));
      processed += batch.length;
    }
    if (due.length < batchSize) break;
  }
  return { processed, remindersEnqueued: reminders.enqueued };
}

type BookingNotifySource = {
  id: string;
  slotStart: Date | null;
  massageType: string | null;
  clientName: string;
  cancelReason?: string | null;
  masseur: {
    id: string;
    name: string | null;
    email: string;
    timezone: string;
    preferredLocale: string;
  };
  client: {
    id: string;
    name: string | null;
    email: string;
    preferredLocale: string;
    deletedAt: Date | null;
  } | null;
};

function bookingSelect() {
  return {
    id: true,
    slotStart: true,
    massageType: true,
    clientName: true,
    cancelReason: true,
    masseur: {
      select: {
        id: true,
        name: true,
        email: true,
        timezone: true,
        preferredLocale: true,
      },
    },
    client: {
      select: {
        id: true,
        name: true,
        email: true,
        preferredLocale: true,
        deletedAt: true,
      },
    },
  } as const;
}

async function loadBooking(bookingId: string, db: Pick<Prisma.TransactionClient, "booking"> = prisma): Promise<BookingNotifySource | null> {
  return db.booking.findUnique({
    where: { id: bookingId },
    select: bookingSelect(),
  });
}

function buildPayload(options: {
  booking: BookingNotifySource;
  recipientLocale: "en" | "uk";
  otherPartyName: string;
  appPath: string;
}): NotificationPayload {
  const slot = options.booking.slotStart ?? new Date();
  const timeZone = normalizeTimeZone(options.booking.masseur.timezone);
  return {
    locale: options.recipientLocale,
    slotStartIso: slot.toISOString(),
    timeZone,
    timeZoneLabel: formatTimeZoneOffsetLabel(timeZone, slot),
    massageType: options.booking.massageType,
    servicePlace: null,
    clientAddress: null,
    otherPartyName: options.otherPartyName,
    cancelReasonKey: options.booking.cancelReason ?? null,
    cancelReasonText: null,
    appPath: options.appPath,
  };
}

/** Events 1 + 5 after a client booking create. Skips walk-ins (no client). */
export async function queueBookingCreated(tx: Prisma.TransactionClient, bookingId: string, hasClientNote: boolean): Promise<void> {
  const booking = await loadBooking(bookingId, tx);
  if (!booking?.client || !booking.slotStart) throw new Error("notification_booking_unavailable");

  const masseurLocale =
    booking.masseur.preferredLocale === "uk" ? "uk" : "en";
  const clientLocale =
    booking.client.preferredLocale === "uk" ? "uk" : "en";

  await queueChannels(tx, {
    recipientUserId: booking.masseur.id,
    bookingId: booking.id,
    eventType: "booking_created",
    payload: {
      ...buildPayload({
        booking,
        recipientLocale: masseurLocale,
        otherPartyName: displayName(booking.client, masseurLocale),
        appPath: "/masseur/dashboard",
      }),
      hasClientNote,
    },
  }, true);

  await queueChannels(tx, {
    recipientUserId: booking.client.id,
    bookingId: booking.id,
    eventType: "booking_confirmed",
    payload: buildPayload({
      booking,
      recipientLocale: clientLocale,
      otherPartyName: displayName(booking.masseur, clientLocale),
      appPath: "/client/dashboard",
    }),
  }, true);
}

/**
 * A client moved a session (#387). Reuses the created / confirmed events so the
 * recipients' channel settings still apply; the payload names the earlier time.
 * One message per move, however many hours it holds. The old hours are cancelled
 * without a cancellation notice.
 */
export async function queueBookingRescheduled(
  tx: Prisma.TransactionClient,
  input: { firstBookingId: string; previousStartIso: string; hourCount: number },
): Promise<void> {
  const booking = await loadBooking(input.firstBookingId, tx);
  if (!booking?.client || !booking.slotStart) throw new Error("notification_booking_unavailable");
  const extra = { rescheduledFromIso: input.previousStartIso, hourCount: input.hourCount };
  const masseurLocale = booking.masseur.preferredLocale === "uk" ? "uk" : "en";
  const clientLocale = booking.client.preferredLocale === "uk" ? "uk" : "en";

  await queueChannels(tx, {
    recipientUserId: booking.masseur.id,
    bookingId: booking.id,
    eventType: "booking_created",
    payload: {
      ...buildPayload({
        booking,
        recipientLocale: masseurLocale,
        otherPartyName: displayName(booking.client, masseurLocale),
        appPath: "/masseur/dashboard",
      }),
      ...extra,
    },
  }, true);

  await queueChannels(tx, {
    recipientUserId: booking.client.id,
    bookingId: booking.id,
    eventType: "booking_confirmed",
    payload: {
      ...buildPayload({
        booking,
        recipientLocale: clientLocale,
        otherPartyName: displayName(booking.masseur, clientLocale),
        appPath: "/client/dashboard",
      }),
      ...extra,
    },
  }, true);
}

export async function notifyBookingCreated(bookingId: string, hasClientNote: boolean): Promise<void> {
  await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    await queueBookingCreated(tx, bookingId, hasClientNote);
  });
}

/** Event 2 — client cancelled. */
export async function queueClientCancelledBooking(
  tx: Prisma.TransactionClient, bookingId: string,
): Promise<void> {
  const booking = await loadBooking(bookingId, tx);
  if (!booking?.client || !booking.slotStart) return;

  const masseurLocale =
    booking.masseur.preferredLocale === "uk" ? "uk" : "en";

  await queueChannels(tx, {
    recipientUserId: booking.masseur.id,
    bookingId: booking.id,
    eventType: "booking_cancelled_by_client",
    payload: buildPayload({
      booking,
      recipientLocale: masseurLocale,
      otherPartyName: displayName(booking.client, masseurLocale),
      appPath: "/masseur/dashboard",
    }),
  });
}

export async function notifyClientCancelledBooking(bookingId: string): Promise<void> {
  await prisma.$transaction(async tx => { await lockNotificationPrivacy(tx); await queueClientCancelledBooking(tx, bookingId); });
}

/** Event 3 — masseur cancelled. */
export async function queueMasseurCancelledBooking(
  tx: Prisma.TransactionClient, bookingId: string,
): Promise<void> {
  const booking = await loadBooking(bookingId, tx);
  if (!booking?.client || !booking.slotStart) return;

  const clientLocale =
    booking.client.preferredLocale === "uk" ? "uk" : "en";

  await queueChannels(tx, {
    recipientUserId: booking.client.id,
    bookingId: booking.id,
    eventType: "booking_cancelled_by_masseur",
    payload: buildPayload({
      booking,
      recipientLocale: clientLocale,
      otherPartyName: displayName(booking.masseur, clientLocale),
      appPath: "/client/dashboard",
    }),
  });
}

export async function notifyMasseurCancelledBooking(bookingId: string): Promise<void> {
  await prisma.$transaction(async tx => { await lockNotificationPrivacy(tx); await queueMasseurCancelledBooking(tx, bookingId); });
}

/** Neutral cancellation sent to the other participant after an admin block. */
export async function queueBlockCancellation(
  tx: Prisma.TransactionClient, bookingId: string, blockedPortal: "client" | "masseur", channels: readonly ("email" | "telegram")[],
): Promise<void> {
  const booking = await loadBooking(bookingId, tx);
  if (!booking?.slotStart) throw new Error("notification_booking_unavailable");
  if (blockedPortal === "masseur" && !booking.client) return;
  const recipient = blockedPortal === "client" ? booking.masseur : booking.client!;
  const locale = recipient.preferredLocale === "uk" ? "uk" : "en";
  const other = blockedPortal === "client" ? booking.client : booking.masseur;
  await queueChannels(tx, {
    recipientUserId: recipient.id,
    bookingId,
    eventType: blockedPortal === "client" ? "booking_cancelled_for_masseur" : "booking_cancelled_for_client",
    payload: buildPayload({
      booking,
      recipientLocale: locale,
      otherPartyName: displayName(other ?? {}, locale),
      appPath: blockedPortal === "client" ? "/masseur/dashboard" : "/client/dashboard",
    }),
  }, true, channels);
}

/**
 * Event 4 — auto-cancel when a client deletes their account.
 * Call site arrives in PR 14; exported now for the contract.
 */
export async function queueClientDeletedCancellationNotice(
  tx: Prisma.TransactionClient, bookingId: string,
): Promise<void> {
  const booking = await loadBooking(bookingId, tx);
  if (!booking?.slotStart) return;

  const masseurLocale =
    booking.masseur.preferredLocale === "uk" ? "uk" : "en";
  // Prefer the deleted-user label over anonymised email / empty names (#131).
  const otherName = booking.client
    ? displayName(booking.client, masseurLocale)
    : displayBookingClientName(booking.clientName, masseurLocale);

  await queueChannels(tx, {
    recipientUserId: booking.masseur.id,
    bookingId: booking.id,
    eventType: "booking_cancelled_client_deleted",
    payload: buildPayload({
      booking: {
        ...booking,
        cancelReason: booking.cancelReason ?? "client_account_deleted",
      },
      recipientLocale: masseurLocale,
      otherPartyName: otherName,
      appPath: "/masseur/dashboard",
    }),
  });
}

export async function enqueueClientDeletedCancellationNotice(bookingId: string): Promise<void> {
  await prisma.$transaction(async tx => { await lockNotificationPrivacy(tx); await queueClientDeletedCancellationNotice(tx, bookingId); });
}

/** Client session reminder (BR-009); not critical. */
async function queueBookingReminder(tx: Prisma.TransactionClient, bookingId: string): Promise<void> {
  const booking = await loadBooking(bookingId, tx);
  if (!booking?.client || !booking.slotStart) return;

  const clientLocale =
    booking.client.preferredLocale === "uk" ? "uk" : "en";

  await queueChannels(tx, {
    recipientUserId: booking.client.id,
    bookingId: booking.id,
    eventType: "booking_reminder",
    payload: buildPayload({
      booking,
      recipientLocale: clientLocale,
      otherPartyName: displayName(booking.masseur, clientLocale),
      appPath: "/client/dashboard",
    }),
  });
}

export async function notifyBookingReminder(bookingId: string): Promise<void> {
  await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    await queueBookingReminder(tx, bookingId);
  });
}

/**
 * Find due client reminders, claim with reminderSentAt, then enqueue.
 * Uses the masseur's current reminderHours (null = Off).
 */
export async function processDueBookingReminders(
  now = new Date(),
  limit = 50,
): Promise<{ enqueued: number }> {
  const batchSize = Math.max(1, Math.min(limit, 500));
  const deadline = Date.now() + 10_000;
  let enqueued = 0;
  do {
    const candidates = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT b.id FROM "Booking" b JOIN "User" m ON m.id = b."masseurId"
      WHERE b.status = 'confirmed' AND b."clientUserId" IS NOT NULL
        AND b."reminderSentAt" IS NULL AND b."slotStart" > (${now}::timestamptz AT TIME ZONE 'UTC')
        AND m."reminderHours" IS NOT NULL
        AND b."slotStart" <= (${now}::timestamptz AT TIME ZONE 'UTC') + (CASE WHEN m."reminderHours" IN (2,4,12,24) THEN m."reminderHours" ELSE 24 END * INTERVAL '1 hour')
        AND b."createdAt" < b."slotStart" - (CASE WHEN m."reminderHours" IN (2,4,12,24) THEN m."reminderHours" ELSE 24 END * INTERVAL '1 hour')
      ORDER BY b."slotStart" ASC, b.id ASC LIMIT ${batchSize}
    `;
    if (!candidates.length) break;
    let progressed = false;
    for (const candidate of candidates) {
      if (Date.now() >= deadline) break;
      try {
        const claimed = await prisma.$transaction(async tx => {
          await lockNotificationPrivacy(tx);
          const row = await tx.booking.findUnique({ where: { id: candidate.id }, select: { id: true, slotStart: true, createdAt: true, reminderSentAt: true, status: true, clientUserId: true, masseur: { select: { reminderHours: true } } } });
          if (!row?.slotStart || !isBookingDueForReminder({ ...row, slotStart: row.slotStart, reminderHours: resolveReminderHours(row.masseur.reminderHours), now })) return false;
          const claim = await tx.booking.updateMany({ where: { id: row.id, status: "confirmed", reminderSentAt: null, slotStart: { gt: now } }, data: { reminderSentAt: now } });
          if (!claim.count) return false;
          await queueBookingReminder(tx, row.id);
          return true;
        });
        if (claimed) { enqueued++; progressed = true; }
      } catch (error) {
        logRouteError("notifications/reminder", error);
        return { enqueued };
      }
    }
    if (!progressed || candidates.length < batchSize) break;
  } while (Date.now() < deadline);
  return { enqueued };
}
