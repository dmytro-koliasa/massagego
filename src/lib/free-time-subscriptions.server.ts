import "server-only";
import { DateTime } from "luxon";
import { resolveBookingLeadHours } from "@/lib/booking-settings";
import { getClientBookableMasseur } from "@/lib/client-bookable-masseur";
import {
  decideNotice,
  FREE_TIME_MAX_ACTIVE,
  FREE_TIME_MAX_REPORTED,
  matchingWindows,
  subscriptionExpiry,
  type FreeTimeConditions,
} from "@/lib/free-time-window";
import { listedMasseurWhere } from "@/lib/masseur-catalog";
import {
  clientBookingWindowLastDay,
  isClientBookableSlot,
  resolveTimeZone,
} from "@/lib/masseur-time";
import { queueFreeTimeNotice } from "@/lib/notifications/free-time-notice";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { notificationPartyName } from "@/lib/notifications/party-name";
import { prisma } from "@/lib/prisma";
import { isInTimeOff } from "@/lib/time-off-period";
import { formatTimeZoneOffsetLabel } from "@/lib/timezone";
import type { FreeTimeSubscriptionInput } from "@/lib/validation/free-time";

export type FreeTimeCode =
  | "forbidden"
  | "not_found"
  | "limit_reached"
  | "invalid_dates"
  | "home_visit_unavailable";

export class FreeTimeError extends Error {
  readonly code: FreeTimeCode;
  constructor(code: FreeTimeCode) {
    super(code);
    this.name = "FreeTimeError";
    this.code = code;
  }
}

export type FreeTimeSubscriptionDto = {
  id: string;
  masseurId: string;
  masseurName: string | null;
  masseurSlug: string | null;
  dateFrom: string;
  dateTo: string;
  fromHour: number;
  toHour: number;
  homeVisit: boolean;
  expiresAt: string;
  timeZone: string;
};

function toDto(row: {
  id: string;
  masseurUserId: string;
  dateFrom: string;
  dateTo: string;
  fromMinute: number;
  toMinute: number;
  homeVisit: boolean;
  expiresAt: Date;
  masseur: { name: string | null; slug: string | null; timezone: string };
}): FreeTimeSubscriptionDto {
  return {
    id: row.id,
    masseurId: row.masseurUserId,
    masseurName: row.masseur.name,
    masseurSlug: row.masseur.slug,
    dateFrom: row.dateFrom,
    dateTo: row.dateTo,
    fromHour: row.fromMinute / 60,
    toHour: row.toMinute / 60,
    homeVisit: row.homeVisit,
    expiresAt: row.expiresAt.toISOString(),
    timeZone: resolveTimeZone(row.masseur.timezone),
  };
}

const dtoSelect = {
  id: true,
  masseurUserId: true,
  dateFrom: true,
  dateTo: true,
  fromMinute: true,
  toMinute: true,
  homeVisit: true,
  expiresAt: true,
  masseur: { select: { name: true, slug: true, timezone: true } },
} as const;

/** Active, unexpired subscriptions of a client; optionally for one masseur. */
export async function listFreeTimeSubscriptions(
  clientUserId: string,
  options: { masseurId?: string; now?: Date } = {},
): Promise<FreeTimeSubscriptionDto[]> {
  const rows = await prisma.freeTimeSubscription.findMany({
    where: {
      clientUserId,
      status: "active",
      expiresAt: { gt: options.now ?? new Date() },
      ...(options.masseurId ? { masseurUserId: options.masseurId } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: dtoSelect,
  });
  return rows.map(toDto);
}

/**
 * Creates or updates the one subscription of this client for this masseur. The
 * limit is checked under a lock on the client's row. Subscribing again replaces
 * the conditions and starts a fresh term; what was reported before is forgotten.
 */
export async function saveFreeTimeSubscription(options: {
  clientUserId: string;
  input: FreeTimeSubscriptionInput;
  now?: Date;
}): Promise<FreeTimeSubscriptionDto> {
  const { clientUserId, input } = options;
  const now = options.now ?? new Date();

  const masseur = await getClientBookableMasseur(input.masseurId);
  if (!masseur) throw new FreeTimeError("not_found");
  const zone = resolveTimeZone(masseur.timezone);
  if (input.homeVisit && !masseur.servicePlaces.includes("home_visit")) {
    throw new FreeTimeError("home_visit_unavailable");
  }

  const today = DateTime.fromJSDate(now, { zone }).toISODate()!;
  const lastDay = DateTime.fromJSDate(clientBookingWindowLastDay(now, zone), { zone }).toISODate()!;
  if (input.dateTo < today || input.dateTo > lastDay) throw new FreeTimeError("invalid_dates");
  const dateFrom = input.dateFrom < today ? today : input.dateFrom;
  if (dateFrom > input.dateTo) throw new FreeTimeError("invalid_dates");

  const data = {
    dateFrom,
    dateTo: input.dateTo,
    fromMinute: input.fromHour * 60,
    toMinute: input.toHour * 60,
    homeVisit: input.homeVisit,
    status: "active" as const,
    expiresAt: subscriptionExpiry(input.dateTo, zone, now),
    reportedJson: "[]",
    lastNotifiedAt: null,
    lastCheckedAt: null,
  };

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User"
      WHERE "id" = ${clientUserId}
        AND "portal" = 'client' AND "deletedAt" IS NULL AND "blockedAt" IS NULL
      FOR UPDATE`;
    if (locked.length === 0) throw new FreeTimeError("forbidden");

    const existing = await tx.freeTimeSubscription.findUnique({
      where: { clientUserId_masseurUserId: { clientUserId, masseurUserId: masseur.id } },
      select: { id: true, status: true, expiresAt: true },
    });
    const wasActive = Boolean(existing && existing.status === "active" && existing.expiresAt > now);
    if (!wasActive) {
      const active = await tx.freeTimeSubscription.count({
        where: { clientUserId, status: "active", expiresAt: { gt: now } },
      });
      if (active >= FREE_TIME_MAX_ACTIVE) throw new FreeTimeError("limit_reached");
    }

    const row = await tx.freeTimeSubscription.upsert({
      where: { clientUserId_masseurUserId: { clientUserId, masseurUserId: masseur.id } },
      create: { clientUserId, masseurUserId: masseur.id, ...data },
      update: data,
      select: dtoSelect,
    });
    return toDto(row);
  });
}

/** Switches a subscription off. Another client's or a missing one is "not found". */
export async function switchOffFreeTimeSubscription(options: {
  clientUserId: string;
  id: string;
}): Promise<void> {
  const result = await prisma.freeTimeSubscription.updateMany({
    where: { id: options.id, clientUserId: options.clientUserId },
    data: { status: "off" },
  });
  if (result.count === 0) throw new FreeTimeError("not_found");
}

/** Free, bookable hours of one masseur between two instants. */
async function loadFreeStarts(
  masseurId: string,
  zone: string,
  leadHours: number,
  from: Date,
  to: Date,
  now: Date,
): Promise<Date[]> {
  const [slots, bookings, timeOffs] = await Promise.all([
    prisma.availabilitySlot.findMany({
      where: { masseurId, start: { gte: from, lt: to } },
      select: { start: true },
    }),
    prisma.booking.findMany({
      where: { masseurId, status: { not: "cancelled" }, slotStart: { gte: from, lt: to } },
      select: { slotStart: true },
    }),
    prisma.timeOff.findMany({
      where: { masseurId, end: { gt: from }, start: { lt: to } },
      select: { start: true, end: true },
    }),
  ]);
  const booked = new Set(bookings.map((row) => row.slotStart?.getTime()));
  return slots
    .map((slot) => slot.start)
    .filter(
      (start) =>
        !booked.has(start.getTime()) &&
        !isInTimeOff(start, timeOffs) &&
        isClientBookableSlot(start, zone, leadHours, now),
    );
}

export type FreeTimeRunResult = { checked: number; notified: number; stopped: number };

/**
 * Checks a bounded batch of active subscriptions (#386), oldest check first.
 * Called from the notifications cron. Unavailable masseurs or clients stop the
 * subscription silently; a matching window that was not reported yet produces
 * one notice, at most one per subscription every six hours.
 */
export async function processFreeTimeSubscriptions(
  options: { limit?: number; now?: Date } = {},
): Promise<FreeTimeRunResult> {
  const now = options.now ?? new Date();
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const result: FreeTimeRunResult = { checked: 0, notified: 0, stopped: 0 };

  const due = await prisma.freeTimeSubscription.findMany({
    where: { status: "active" },
    orderBy: [{ lastCheckedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: limit,
    select: {
      id: true,
      clientUserId: true,
      masseurUserId: true,
      dateFrom: true,
      dateTo: true,
      fromMinute: true,
      toMinute: true,
      homeVisit: true,
      expiresAt: true,
      reportedJson: true,
      lastNotifiedAt: true,
      lastCheckedAt: true,
      client: { select: { name: true, preferredLocale: true, portal: true, blockedAt: true, deletedAt: true } },
    },
  });

  for (const sub of due) {
    result.checked += 1;
    if (sub.expiresAt <= now) {
      await prisma.freeTimeSubscription.updateMany({ where: { id: sub.id, status: "active" }, data: { status: "expired" } });
      continue;
    }
    const clientOk = sub.client.portal === "client" && !sub.client.blockedAt && !sub.client.deletedAt;
    const masseur = clientOk
      ? await prisma.user.findFirst({
          where: { id: sub.masseurUserId, portal: "masseur", ...listedMasseurWhere },
          select: { id: true, name: true, slug: true, timezone: true, bookingLeadHours: true, homeVisitMinHours: true, servicePlaces: true, deletedAt: true },
        })
      : null;
    if (!masseur?.slug) {
      await prisma.freeTimeSubscription.updateMany({ where: { id: sub.id, status: "active" }, data: { status: "inactive" } });
      result.stopped += 1;
      continue;
    }

    const zone = resolveTimeZone(masseur.timezone);
    const from = DateTime.fromISO(sub.dateFrom, { zone }).startOf("day").toJSDate();
    const to = DateTime.fromISO(sub.dateTo, { zone }).endOf("day").toJSDate();
    const free = await loadFreeStarts(
      masseur.id,
      zone,
      resolveBookingLeadHours(masseur.bookingLeadHours),
      from < now ? now : from,
      to,
      now,
    );
    const conditions: FreeTimeConditions = {
      dateFrom: sub.dateFrom,
      dateTo: sub.dateTo,
      fromMinute: sub.fromMinute,
      toMinute: sub.toMinute,
      minRun: sub.homeVisit ? Math.max(1, masseur.homeVisitMinHours) : 1,
    };
    const windows = matchingWindows(free, zone, conditions);
    const reported = (() => {
      try {
        const parsed: unknown = JSON.parse(sub.reportedJson);
        return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
      } catch {
        return [];
      }
    })();
    // The first check only records what is free already: the notice is about time that frees up later.
    const decision =
      sub.lastCheckedAt === null
        ? { notify: [], reported: windows.map((window) => window.start.toISOString()).slice(-FREE_TIME_MAX_REPORTED) }
        : decideNotice({ windows, reported, lastNotifiedAt: sub.lastNotifiedAt, now });

    if (decision.notify.length === 0) {
      await prisma.freeTimeSubscription.updateMany({
        where: { id: sub.id, status: "active" },
        data: { lastCheckedAt: now, reportedJson: JSON.stringify(decision.reported) },
      });
      continue;
    }

    const locale = sub.client.preferredLocale === "uk" ? "uk" : "en";
    const first = decision.notify[0]!.start;
    const week = DateTime.fromJSDate(first, { zone }).toISODate()!;
    const sent = await prisma.$transaction(async (tx) => {
      await lockNotificationPrivacy(tx);
      // Only one parallel run may claim this notice.
      const claimed = await tx.freeTimeSubscription.updateMany({
        where: { id: sub.id, status: "active", lastNotifiedAt: sub.lastNotifiedAt },
        data: {
          lastCheckedAt: now,
          lastNotifiedAt: now,
          reportedJson: JSON.stringify(decision.reported),
        },
      });
      if (claimed.count === 0) return false;
      await queueFreeTimeNotice(tx, {
        subscriptionId: sub.id,
        recipientUserId: sub.clientUserId,
        noticeAt: now,
        payload: {
          locale,
          slotStartIso: first.toISOString(),
          timeZone: zone,
          timeZoneLabel: formatTimeZoneOffsetLabel(zone, first),
          massageType: null,
          otherPartyName: notificationPartyName(masseur, locale),
          appPath: `/client/masseur/${encodeURIComponent(masseur.slug!)}?week=${week}`,
          windows: decision.notify.map((window) => ({
            start: window.start.toISOString(),
            hours: window.hours,
          })),
        },
      });
      return true;
    });
    if (sent) result.notified += 1;
  }
  return result;
}

/**
 * Daily cleanup (#386): mark ended subscriptions expired and delete finished
 * ones 30 days after they ended or were switched off.
 */
export async function cleanupFreeTimeSubscriptions(now = new Date()): Promise<{ expired: number; deleted: number }> {
  const expired = await prisma.freeTimeSubscription.updateMany({
    where: { status: "active", expiresAt: { lte: now } },
    data: { status: "expired" },
  });
  const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const deleted = await prisma.freeTimeSubscription.deleteMany({
    where: {
      OR: [
        { status: "expired", expiresAt: { lt: cutoff } },
        { status: { in: ["off", "inactive"] }, updatedAt: { lt: cutoff } },
      ],
    },
  });
  return { expired: expired.count, deleted: deleted.count };
}

/** True when the masseur has at least one free, bookable hour on this day (masseur's zone). */
export async function hasFreeTimeOnDay(options: {
  masseurId: string;
  timeZone: string;
  bookingLeadHours: number | null | undefined;
  day: string;
  now?: Date;
}): Promise<boolean> {
  const now = options.now ?? new Date();
  const zone = resolveTimeZone(options.timeZone);
  const start = DateTime.fromISO(options.day, { zone }).startOf("day");
  if (!start.isValid) return false;
  const free = await loadFreeStarts(
    options.masseurId,
    zone,
    resolveBookingLeadHours(options.bookingLeadHours),
    start.toJSDate(),
    start.endOf("day").toJSDate(),
    now,
  );
  return free.length > 0;
}
