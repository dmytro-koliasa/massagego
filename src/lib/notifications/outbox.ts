import "server-only";
import { z } from "zod";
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
import { isPastRetryWindow } from "@/lib/notifications/retry";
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
    }).parse(JSON.parse(row.payloadJson));
    new Intl.DateTimeFormat("en", { timeZone: parsed.timeZone });
    payload = { ...parsed, appPath: inAppNotificationHref(row.eventType as NotificationEventType, row.bookingId) };
  } catch {
    await markDead(id, row.attemptCount, "invalid_payload", leaseExpiresAt);
    return;
  }

  if (row.channel === "telegram") {
    const chatId = row.user.telegramChatId?.trim();
    if (!chatId) {
      await markDead(
        id,
        row.attemptCount + 1,
        "telegram_not_linked",
        leaseExpiresAt,
      );
      return;
    }
    const rendered = renderNotificationTelegram(
      row.eventType as NotificationEventType,
      payload,
      appOrigin(),
    );
    const result = await sendTelegramMessage({
      chatId,
      text: rendered.text,
    });
    if (result.ok) {
      await markSent(id, row.attemptCount + 1, now, leaseExpiresAt);
      return;
    }
    if (result.error === "telegram_not_configured") {
      await markDead(id, row.attemptCount, "telegram_not_configured", leaseExpiresAt);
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
    await markDead(
      id,
      row.attemptCount + 1,
      "recipient_email_unverified",
      leaseExpiresAt,
    );
    return;
  }

  const rendered = renderNotificationEmail(
    row.eventType as NotificationEventType,
    payload,
    appOrigin(),
  );
  const result = await sendEmail({
    to: email,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  });

  if (result.ok) {
    await markSent(id, row.attemptCount + 1, now, leaseExpiresAt);
    return;
  }

  if (result.error === "email_not_configured") {
    await markDead(id, row.attemptCount, "email_not_configured", leaseExpiresAt);
    return;
  }

  await markUncertain(
    id,
    row.attemptCount + 1,
    leaseExpiresAt,
  );
}

export async function enqueueAndSendEmailNotification(options: {
  recipientUserId: string;
  bookingId: string;
  eventType: NotificationEventType;
  payload: NotificationPayload;
}): Promise<{ outboxId: string } | { skipped: string }> {
  const enabled = await isEmailNotificationEnabled(
    options.recipientUserId,
    options.eventType,
  );
  if (!enabled) {
    return { skipped: "pref_disabled" };
  }

  const row = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const payload = await safeNotificationPayload(tx, options);
    if (!payload) return null;
    payload.appPath = inAppNotificationHref(options.eventType, options.bookingId);
    const recipient = await tx.user.findUnique({
      where: { id: options.recipientUserId },
      select: { email: true, emailVerified: true },
    });
    if (!recipient?.emailVerified || !recipient.email?.trim() || isSyntheticClientEmail(recipient.email)) return null;
    return tx.notificationOutbox.create({
      data: {
        userId: options.recipientUserId, bookingId: options.bookingId,
        eventType: options.eventType, channel: "email", status: "pending",
        nextAttemptAt: new Date(), payloadJson: JSON.stringify(payload),
      },
      select: { id: true },
    });
  });
  if (!row) return { skipped: "recipient_or_booking_unavailable" };

  await deliverOutboxRow(row.id);
  return { outboxId: row.id };
}

export async function enqueueAndSendTelegramNotification(options: {
  recipientUserId: string;
  bookingId: string;
  eventType: NotificationEventType;
  payload: NotificationPayload;
}): Promise<{ outboxId: string } | { skipped: string }> {
  const enabled = await isTelegramNotificationEnabled(
    options.recipientUserId,
    options.eventType,
  );
  if (!enabled) {
    return { skipped: "pref_disabled" };
  }

  const row = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const payload = await safeNotificationPayload(tx, options);
    if (!payload) return null;
    payload.appPath = inAppNotificationHref(options.eventType, options.bookingId);
    const recipient = await tx.user.findUnique({ where: { id: options.recipientUserId }, select: { telegramChatId: true } });
    if (!recipient?.telegramChatId) return null;
    return tx.notificationOutbox.create({
      data: {
        userId: options.recipientUserId, bookingId: options.bookingId,
        eventType: options.eventType, channel: "telegram", status: "pending",
        nextAttemptAt: new Date(), payloadJson: JSON.stringify(payload),
      },
      select: { id: true },
    });
  });
  if (!row) return { skipped: "recipient_or_booking_unavailable" };

  await deliverOutboxRow(row.id);
  return { outboxId: row.id };
}

async function enqueueChannels(options: {
  recipientUserId: string;
  bookingId: string;
  eventType: NotificationEventType;
  payload: NotificationPayload;
}): Promise<void> {
  try {
    await prisma.$transaction(async tx => {
      await lockNotificationPrivacy(tx);
      const payload = await safeNotificationPayload(tx, options);
      if (payload) await createInAppNotification({ ...options, payload }, tx);
    });
  } catch (error) {
    logRouteError("notifications/inbox", error);
  }
  await enqueueAndSendEmailNotification(options);
  await enqueueAndSendTelegramNotification(options);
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
        { status: "dead", attemptCount: { gt: 0 } },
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
          { status: "dead", attemptCount: { gt: 0 } },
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
  const due = await prisma.notificationOutbox.findMany({
    where: {
      status: "pending",
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });

  for (const row of due) {
    await deliverOutboxRow(row.id);
  }
  return { processed: due.length, remindersEnqueued: reminders.enqueued };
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

async function loadBooking(bookingId: string): Promise<BookingNotifySource | null> {
  return prisma.booking.findUnique({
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
export async function notifyBookingCreated(bookingId: string, hasClientNote: boolean): Promise<void> {
  const booking = await loadBooking(bookingId);
  if (!booking?.client || !booking.slotStart) return;

  const masseurLocale =
    booking.masseur.preferredLocale === "uk" ? "uk" : "en";
  const clientLocale =
    booking.client.preferredLocale === "uk" ? "uk" : "en";

  await enqueueChannels({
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
  });

  await enqueueChannels({
    recipientUserId: booking.client.id,
    bookingId: booking.id,
    eventType: "booking_confirmed",
    payload: buildPayload({
      booking,
      recipientLocale: clientLocale,
      otherPartyName: displayName(booking.masseur, clientLocale),
      appPath: "/client/dashboard",
    }),
  });
}

/** Event 2 — client cancelled. */
export async function notifyClientCancelledBooking(
  bookingId: string,
): Promise<void> {
  const booking = await loadBooking(bookingId);
  if (!booking?.client || !booking.slotStart) return;

  const masseurLocale =
    booking.masseur.preferredLocale === "uk" ? "uk" : "en";

  await enqueueChannels({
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

/** Event 3 — masseur cancelled. */
export async function notifyMasseurCancelledBooking(
  bookingId: string,
): Promise<void> {
  const booking = await loadBooking(bookingId);
  if (!booking?.client || !booking.slotStart) return;

  const clientLocale =
    booking.client.preferredLocale === "uk" ? "uk" : "en";

  await enqueueChannels({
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

/**
 * Event 4 — auto-cancel when a client deletes their account.
 * Call site arrives in PR 14; exported now for the contract.
 */
export async function enqueueClientDeletedCancellationNotice(
  bookingId: string,
): Promise<void> {
  const booking = await loadBooking(bookingId);
  if (!booking?.slotStart) return;

  const masseurLocale =
    booking.masseur.preferredLocale === "uk" ? "uk" : "en";
  // Prefer the deleted-user label over anonymised email / empty names (#131).
  const otherName = booking.client
    ? displayName(booking.client, masseurLocale)
    : displayBookingClientName(booking.clientName, masseurLocale);

  await enqueueChannels({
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

/** Client session reminder (BR-009); not critical. */
export async function notifyBookingReminder(bookingId: string): Promise<void> {
  const booking = await loadBooking(bookingId);
  if (!booking?.client || !booking.slotStart) return;

  const clientLocale =
    booking.client.preferredLocale === "uk" ? "uk" : "en";

  await enqueueChannels({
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

/**
 * Find due client reminders, claim with reminderSentAt, then enqueue.
 * Uses the masseur's current reminderHours (null = Off).
 */
export async function processDueBookingReminders(
  now = new Date(),
  limit = 50,
): Promise<{ enqueued: number }> {
  const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const candidates = await prisma.booking.findMany({
    where: {
      status: "confirmed",
      clientUserId: { not: null },
      reminderSentAt: null,
      slotStart: { gt: now, lte: horizon },
    },
    take: limit,
    select: {
      id: true,
      slotStart: true,
      createdAt: true,
      reminderSentAt: true,
      status: true,
      clientUserId: true,
      masseur: { select: { reminderHours: true } },
    },
  });

  let enqueued = 0;
  for (const row of candidates) {
    if (!row.slotStart || !row.clientUserId) continue;
    const reminderHours = resolveReminderHours(row.masseur.reminderHours);
    if (
      !isBookingDueForReminder({
        now,
        slotStart: row.slotStart,
        createdAt: row.createdAt,
        reminderHours,
        reminderSentAt: row.reminderSentAt,
        status: row.status,
        clientUserId: row.clientUserId,
      })
    ) {
      continue;
    }

    const claimed = await prisma.booking.updateMany({
      where: {
        id: row.id,
        reminderSentAt: null,
        status: "confirmed",
      },
      data: { reminderSentAt: now },
    });
    if (claimed.count === 0) continue;

    try {
      await notifyBookingReminder(row.id);
      enqueued += 1;
    } catch (error) {
      await prisma.booking.update({
        where: { id: row.id },
        data: { reminderSentAt: null },
      });
      logRouteError("notifications/reminder", error);
    }
  }

  return { enqueued };
}
