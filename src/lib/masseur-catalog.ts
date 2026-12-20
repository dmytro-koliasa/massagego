import { isInTimeOff } from "@/lib/time-off-period";
import type { Prisma } from "@/generated/prisma/client";
import { DateTime } from "luxon";
import { SLOT_MS } from "@/lib/booking-constants";
import { resolveBookingLeadHours } from "@/lib/booking-settings";
import { dictionaries } from "@/lib/i18n";
import { CUSTOM_MASSAGE_TYPE_PREFIX, MASSAGE_TYPE_IDS } from "@/lib/massage-types";
import {
  clientBookingWindowExclusiveEnd,
  isClientBookableSlot,
  resolveTimeZone,
} from "@/lib/masseur-time";
import {
  masseurListingGaps,
  type ListedMasseurProfileFields,
} from "@/lib/masseur-listing";
import { prisma } from "@/lib/prisma";
import { HOME_VISIT_ONLY_JSON } from "@/lib/service-places";
import { formatTimeZoneOffsetLabel } from "@/lib/timezone";

export type { ListedMasseurProfileFields };

/** Profile fields required for a masseur to appear in the client catalog (BR-010). */
export function isCompleteMasseurProfile(
  user: ListedMasseurProfileFields,
): boolean {
  const gaps = masseurListingGaps({
    ...user,
    emailVerified: new Date(0),
    hasAvailability: true,
  });
  return gaps.length === 0;
}

/**
 * Listed = complete profile + verified email (#78) + at least one AvailabilitySlot
 * ever (BR-010). Pass `hasAvailability` or `_count.availabilitySlots`.
 */
export function isMasseurListed(
  user: ListedMasseurProfileFields & {
    hasAvailability?: boolean;
    _count?: { availabilitySlots?: number; addresses?: number };
  },
): boolean {
  if (user.blockedAt || user.deletedAt) {
    return false;
  }
  return masseurListingGaps(user).length === 0;
}

/** Prisma fragment: complete profile + verified email + ever had an availability row. */
export const listedMasseurWhere: Prisma.UserWhereInput = {
  AND: [
    { deletedAt: null },
    { blockedAt: null },
    { emailVerified: { not: null } },
    { AND: [{ name: { not: null } }, { name: { not: "" } }] },
    { AND: [{ cityPlaceId: { not: null } }, { cityPlaceId: { not: "" } }] },
    { servicePlaces: { not: "[]" } },
    // Only offer profiles with a selectable service, before counting/pagination.
    {
      OR: [
        ...MASSAGE_TYPE_IDS.map((id) => ({
          massageTypes: { contains: JSON.stringify(id) },
        })),
        {
          massageTypes: {
            contains: `"${CUSTOM_MASSAGE_TYPE_PREFIX}`,
            not: { contains: JSON.stringify(CUSTOM_MASSAGE_TYPE_PREFIX) },
          },
        },
      ],
    },
    { professionLabels: { not: "[]" } },
    {
      OR: [
        { addresses: { some: {} } },
        { servicePlaces: HOME_VISIT_ONLY_JSON },
      ],
    },
    {
      OR: [
        { NOT: { servicePlaces: { contains: '"home_visit"' } } },
        {
          AND: [
            { homeVisitTravelNoteEn: { not: null } },
            { homeVisitTravelNoteEn: { not: "" } },
            { homeVisitTravelNoteUk: { not: null } },
            { homeVisitTravelNoteUk: { not: "" } },
          ],
        },
      ],
    },
    { AND: [{ phone: { not: null } }, { phone: { not: "" } }] },
    { availabilitySlots: { some: {} } },
  ],
};

export type CatalogLocale = "en" | "uk";

/** Red plaque when no bookable free slot exists in the window. */
export function formatNoFreeTimeLabel(locale: CatalogLocale): string {
  return dictionaries[locale].availabilityNoFreeTime;
}

/**
 * Green plaque: "Nearest: today, HH:mm (Kyiv, UTC+02:00)" / UK equivalent.
 * `weekday+date` for days beyond tomorrow.
 */
export function formatNearestLabel(
  instant: Date,
  timezone: string | null,
  locale: CatalogLocale,
  now: Date = new Date(),
): string {
  const phrases = dictionaries[locale];
  const zone = resolveTimeZone(timezone);
  const slot = DateTime.fromJSDate(instant, { zone });
  const today = DateTime.fromJSDate(now, { zone }).startOf("day");
  const dayDiff = Math.round(slot.startOf("day").diff(today, "days").days);
  const time = slot.toFormat("HH:mm");
  const tzLabel = formatTimeZoneOffsetLabel(zone, instant);

  let when: string;
  if (dayDiff === 0) {
    when = `${phrases.availabilityNearestToday}, ${time}`;
  } else if (dayDiff === 1) {
    when = `${phrases.availabilityNearestTomorrow}, ${time}`;
  } else {
    const weekdayDate = slot
      .setLocale(locale === "uk" ? "uk" : "en-GB")
      .toFormat("ccc, d LLL");
    when = `${weekdayDate}, ${time}`;
  }

  return `${phrases.availabilityNearest}: ${when} (${tzLabel})`;
}

export function availabilityLabelForNearest(
  nearest: Date | null,
  timezone: string | null,
  locale: CatalogLocale,
  now: Date = new Date(),
): string {
  if (!nearest) return formatNoFreeTimeLabel(locale);
  return formatNearestLabel(nearest, timezone, locale, now);
}

/** Free-time first, then `createdAt` DESC within each group. */
export function compareMasseurCatalogOrder(
  a: { hasFreeTime: boolean; createdAt: Date | string },
  b: { hasFreeTime: boolean; createdAt: Date | string },
): number {
  if (a.hasFreeTime !== b.hasFreeTime) {
    return a.hasFreeTime ? -1 : 1;
  }
  const aTime = new Date(a.createdAt).getTime();
  const bTime = new Date(b.createdAt).getTime();
  return bTime - aTime;
}

export type MasseurNearestContext = {
  id: string;
  timezone: string | null;
  bookingLeadHours: number | null;
};

const NO_BOOKED_STARTS = new Set<string>();

/**
 * Earliest start a client may book. `starts` must be ascending.
 * Booked instants and slots inside the lead time are skipped.
 */
export function firstBookableSlot(
  starts: readonly Date[],
  bookedStarts: ReadonlySet<string>,
  timezone: string | null,
  bookingLeadHours: number | null,
  now: Date,
): Date | null {
  const zone = resolveTimeZone(timezone);
  const leadHours = resolveBookingLeadHours(bookingLeadHours);
  for (const start of starts) {
    if (bookedStarts.has(start.toISOString())) continue;
    if (!isClientBookableSlot(start, zone, leadHours, now)) continue;
    return start;
  }
  return null;
}

/**
 * Earliest start of a contiguous free run of `minHours` client-bookable hours
 * (#298 home-visit path). `starts` must be ascending.
 */
export function firstBookableConsecutiveRun(
  starts: readonly Date[],
  bookedStarts: ReadonlySet<string>,
  timezone: string | null,
  bookingLeadHours: number | null,
  now: Date,
  minHours: number,
): Date | null {
  const needed = Math.max(1, Math.floor(minHours));
  if (needed <= 1) {
    return firstBookableSlot(
      starts,
      bookedStarts,
      timezone,
      bookingLeadHours,
      now,
    );
  }

  const zone = resolveTimeZone(timezone);
  const leadHours = resolveBookingLeadHours(bookingLeadHours);
  const freeTimes: number[] = [];
  for (const start of starts) {
    if (bookedStarts.has(start.toISOString())) continue;
    if (!isClientBookableSlot(start, zone, leadHours, now)) continue;
    freeTimes.push(start.getTime());
  }

  for (let i = 0; i < freeTimes.length; i += 1) {
    let run = 1;
    for (let j = i + 1; j < freeTimes.length && run < needed; j += 1) {
      if (freeTimes[j]! - freeTimes[j - 1]! !== SLOT_MS) break;
      run += 1;
    }
    if (run >= needed) {
      return new Date(freeTimes[i]!);
    }
  }
  return null;
}

/**
 * Slots, bookings and time off of many masseurs in three queries, for slots
 * starting after `from` and before `to`. Slots in time off are dropped.
 */
async function loadSchedule(ids: string[], from: Date, to: Date) {
  const [slots, bookings, timeOffs] = await Promise.all([
    prisma.availabilitySlot.findMany({
      where: { masseurId: { in: ids }, start: { gt: from, lt: to } },
      orderBy: { start: "asc" },
      select: { masseurId: true, start: true },
    }),
    prisma.booking.findMany({
      where: {
        masseurId: { in: ids },
        slotStart: { gt: from, lt: to },
        status: { not: "cancelled" },
      },
      select: { masseurId: true, slotStart: true },
    }),
    prisma.timeOff.findMany({
      where: { masseurId: { in: ids }, end: { gt: from }, start: { lt: to } },
      select: { masseurId: true, start: true, end: true },
    }),
  ]);

  const timeOffByMasseur = new Map<string, typeof timeOffs>();
  for (const row of timeOffs) {
    timeOffByMasseur.set(row.masseurId, [...(timeOffByMasseur.get(row.masseurId) ?? []), row]);
  }

  const startsByMasseur = new Map<string, Date[]>();
  for (const slot of slots) {
    if (isInTimeOff(slot.start, timeOffByMasseur.get(slot.masseurId) ?? [])) continue;
    const list = startsByMasseur.get(slot.masseurId);
    if (list) list.push(slot.start);
    else startsByMasseur.set(slot.masseurId, [slot.start]);
  }

  const bookedByMasseur = new Map<string, Set<string>>();
  for (const booking of bookings) {
    if (!booking.slotStart) continue;
    const set = bookedByMasseur.get(booking.masseurId);
    if (set) set.add(booking.slotStart.toISOString());
    else bookedByMasseur.set(booking.masseurId, new Set([booking.slotStart.toISOString()]));
  }

  return { startsByMasseur, bookedByMasseur };
}

/**
 * Nearest client-bookable free slot per masseur within the 120-day window
 * and outside that masseur's lead time. Returns `null` when none.
 * Pass `minConsecutiveHours` > 1 for the home-visit book path (#298).
 */
export async function findNearestFreeSlots(
  masseurs: MasseurNearestContext[],
  now: Date = new Date(),
  minConsecutiveHours = 1,
): Promise<Map<string, Date | null>> {
  const result = new Map<string, Date | null>();
  if (masseurs.length === 0) return result;

  for (const masseur of masseurs) {
    result.set(masseur.id, null);
  }

  // Upper bound that covers every masseur zone's exclusive booking window end.
  let rangeEnd = now;
  for (const masseur of masseurs) {
    const zone = resolveTimeZone(masseur.timezone);
    const end = clientBookingWindowExclusiveEnd(now, zone);
    if (end.getTime() > rangeEnd.getTime()) rangeEnd = end;
  }

  const { startsByMasseur, bookedByMasseur } = await loadSchedule(
    masseurs.map((m) => m.id),
    now,
    rangeEnd,
  );

  const runHours = Math.max(1, Math.floor(minConsecutiveHours));
  for (const masseur of masseurs) {
    const starts = startsByMasseur.get(masseur.id) ?? [];
    const booked = bookedByMasseur.get(masseur.id) ?? NO_BOOKED_STARTS;
    result.set(
      masseur.id,
      runHours > 1
        ? firstBookableConsecutiveRun(
            starts,
            booked,
            masseur.timezone,
            masseur.bookingLeadHours,
            now,
            runHours,
          )
        : firstBookableSlot(
            starts,
            booked,
            masseur.timezone,
            masseur.bookingLeadHours,
            now,
          ),
    );
  }

  return result;
}

export type AvailabilityQuery = MasseurNearestContext & {
  /** Continuous hours a session needs (home visits need more than one). */
  minHours: number;
  /** Start times in [from, to) count. */
  window: { from: Date; to: Date };
};

/**
 * Ids of masseurs with a client-bookable start inside their own window (#391).
 * Same rules as the nearest slot: lead time, booking window, bookings, time
 * off; a block of `minHours` must start in the window. One batch of queries
 * for all masseurs, never one per card.
 */
export async function findMasseursBookableIn(
  queries: AvailabilityQuery[],
  now: Date = new Date(),
): Promise<Set<string>> {
  const matched = new Set<string>();
  const live = queries.filter((q) => q.window.to > q.window.from && q.window.to > now);
  if (live.length === 0) return matched;

  const from = new Date(
    Math.min(...live.map((q) => Math.max(q.window.from.getTime(), now.getTime()))),
  );
  // A block that starts in the window runs on for up to three more hours.
  const to = new Date(
    Math.max(...live.map((q) => q.window.to.getTime())) + 3 * SLOT_MS,
  );
  const { startsByMasseur, bookedByMasseur } = await loadSchedule(
    live.map((q) => q.id),
    new Date(from.getTime() - 1),
    to,
  );

  for (const query of live) {
    const starts = (startsByMasseur.get(query.id) ?? []).filter(
      (start) => start >= query.window.from,
    );
    const first = firstBookableConsecutiveRun(
      starts,
      bookedByMasseur.get(query.id) ?? NO_BOOKED_STARTS,
      query.timezone,
      query.bookingLeadHours,
      now,
      query.minHours,
    );
    if (first && first < query.window.to) matched.add(query.id);
  }
  return matched;
}

/** About a minute: long enough to skip a query, short enough to stay truthful. */
export const NEAREST_FREE_SLOT_TTL_MS = 60_000;

export type NearestAvailability = {
  hasFreeTime: boolean;
  labels: { en: string; uk: string };
};

type NearestSlotCacheEntry = {
  expiresAt: number;
  nearestIso: string | null;
};

const nearestSlotCache = new Map<string, NearestSlotCacheEntry>();

export function clearNearestFreeSlotCache(): void {
  nearestSlotCache.clear();
}

function nearestSlotCacheKey(masseur: MasseurNearestContext): string {
  return `${masseur.id}\0${masseur.timezone ?? ""}\0${masseur.bookingLeadHours ?? ""}`;
}

/**
 * Next bookable instant for one masseur. Repeated reads within
 * {@link NEAREST_FREE_SLOT_TTL_MS} reuse the previous instant.
 * The cache stores that instant only, never phone, address or email.
 * #272 can replace this process cache with route revalidation; until then
 * the public page stays dynamic because the root layout reads the locale cookie.
 */
export async function cachedNearestFreeSlot(
  masseur: MasseurNearestContext,
  now: Date = new Date(),
  load: (
    masseur: MasseurNearestContext,
    now: Date,
  ) => Promise<Date | null> = async (subject, at) => {
    const found = await findNearestFreeSlots([subject], at);
    return found.get(subject.id) ?? null;
  },
): Promise<Date | null> {
  const key = nearestSlotCacheKey(masseur);
  const hit = nearestSlotCache.get(key);
  if (hit && hit.expiresAt > now.getTime()) {
    return hit.nearestIso ? new Date(hit.nearestIso) : null;
  }
  const nearest = await load(masseur, now);
  nearestSlotCache.set(key, {
    expiresAt: now.getTime() + NEAREST_FREE_SLOT_TTL_MS,
    nearestIso: nearest ? nearest.toISOString() : null,
  });
  return nearest;
}

/** Both catalog languages, so a visitor can switch without another fetch. */
export async function nearestAvailabilityForMasseur(
  masseur: MasseurNearestContext,
  now: Date = new Date(),
  minConsecutiveHours = 1,
): Promise<NearestAvailability> {
  const nearest =
    minConsecutiveHours > 1
      ? ((await findNearestFreeSlots([masseur], now, minConsecutiveHours)).get(
          masseur.id,
        ) ?? null)
      : await cachedNearestFreeSlot(masseur, now);
  return {
    hasFreeTime: nearest !== null,
    labels: {
      en: availabilityLabelForNearest(nearest, masseur.timezone, "en", now),
      uk: availabilityLabelForNearest(nearest, masseur.timezone, "uk", now),
    },
  };
}
