import { DateTime } from "luxon";
import { SLOT_MS } from "@/lib/booking-constants";
import { DELETED_USER_NAME_KEY } from "@/lib/deleted-user";

/**
 * The masseur's "Today" block (#378). Pure: the caller loads the rows, the day is
 * the calendar day in the masseur's zone.
 */

export const TODAY_CHANGES_LIMIT = 10;
export const TODAY_CHANGES_WINDOW_MS = 24 * 60 * 60 * 1000;

export type TodayBookingRow = {
  id: string;
  slotStart: Date;
  bookingGroupId: string | null;
  clientUserId: string | null;
  clientName: string;
  clientPhone: string;
  massageType: string | null;
  servicePlace: string;
  createdAt: Date;
  cancelledAt: Date | null;
  client: { deletedAt: Date | null } | null;
};

export type TodaySession = {
  kind: "session";
  bookingId: string;
  start: string;
  end: string;
  clientName: string;
  massageType: string | null;
  servicePlace: string;
  /** Entered by the masseur: no client account. */
  manual: boolean;
  past: boolean;
};

export type TodayFree = { kind: "free"; start: string; end: string };

export type TodayChange = {
  kind: "booked" | "cancelled";
  bookingId: string;
  at: string;
  start: string;
  clientName: string;
};

export type MasseurToday = {
  timeZone: string;
  now: string;
  next: TodaySession | null;
  entries: (TodaySession | TodayFree)[];
  hasPublishedHours: boolean;
  changes: TodayChange[];
};

export function todayBounds(now: Date, zone: string): { from: Date; to: Date } {
  const from = DateTime.fromJSDate(now, { zone }).startOf("day");
  return { from: from.toJSDate(), to: from.plus({ days: 1 }).toJSDate() };
}

function nameOf(row: TodayBookingRow) {
  return row.client?.deletedAt ? DELETED_USER_NAME_KEY : row.clientName;
}

/** Hours of one client request, or of one manual entry, belong together. */
function groupKey(row: TodayBookingRow) {
  if (row.bookingGroupId) return row.bookingGroupId;
  if (row.clientUserId) return row.id;
  return [row.clientName, row.clientPhone, row.servicePlace, row.massageType].join("\n");
}

export function groupSessions(rows: TodayBookingRow[], now: Date): TodaySession[] {
  const sorted = [...rows].sort((a, b) => a.slotStart.getTime() - b.slotStart.getTime());
  const sessions: TodaySession[] = [];
  let previous = null as { key: string; end: number } | null;
  for (const row of sorted) {
    const key = groupKey(row);
    const start = row.slotStart.getTime();
    const end = start + SLOT_MS;
    const last = sessions.at(-1);
    if (last && previous?.key === key && previous.end === start) {
      last.end = new Date(end).toISOString();
      last.past = end <= now.getTime();
    } else {
      sessions.push({
        kind: "session",
        bookingId: row.id,
        start: row.slotStart.toISOString(),
        end: new Date(end).toISOString(),
        clientName: nameOf(row),
        massageType: row.massageType,
        servicePlace: row.servicePlace,
        manual: !row.clientUserId,
        past: end <= now.getTime(),
      });
    }
    previous = { key, end };
  }
  return sessions;
}

/** Published hours that nobody booked and that have not started, merged into ranges. */
function freeRanges(slotStarts: Date[], booked: Set<number>, now: Date): TodayFree[] {
  const ranges: { start: number; end: number }[] = [];
  for (const start of slotStarts.map((date) => date.getTime()).sort((a, b) => a - b)) {
    if (start <= now.getTime() || booked.has(start)) continue;
    const last = ranges.at(-1);
    if (last && last.end === start) last.end = start + SLOT_MS;
    else ranges.push({ start, end: start + SLOT_MS });
  }
  return ranges.map(({ start, end }) => ({
    kind: "free",
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  }));
}

function recentChanges(rows: TodayBookingRow[], now: Date): TodayChange[] {
  const since = now.getTime() - TODAY_CHANGES_WINDOW_MS;
  const changes = new Map<string, TodayChange>();
  const sorted = [...rows].sort((a, b) => a.slotStart.getTime() - b.slotStart.getTime());
  for (const row of sorted) {
    const at = row.cancelledAt ?? row.createdAt;
    if (at.getTime() < since) continue;
    const kind = row.cancelledAt ? "cancelled" : "booked";
    // One line per client request: the first hour stands for the group.
    const key = `${kind}:${row.bookingGroupId ?? row.id}`;
    if (changes.has(key)) continue;
    changes.set(key, {
      kind,
      bookingId: row.id,
      at: at.toISOString(),
      start: row.slotStart.toISOString(),
      clientName: nameOf(row),
    });
  }
  return [...changes.values()]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, TODAY_CHANGES_LIMIT);
}

export function buildMasseurToday(input: {
  now: Date;
  timeZone: string;
  /** Published hours of today. */
  slotStarts: Date[];
  /** Confirmed bookings of today. */
  today: TodayBookingRow[];
  /** Confirmed bookings that have not started, any day, soonest first. */
  upcoming: TodayBookingRow[];
  /** Client bookings and client cancellations of the last 24 hours. */
  changed: TodayBookingRow[];
}): MasseurToday {
  const { now, timeZone } = input;
  const sessions = groupSessions(input.today, now);
  const booked = new Set(input.today.map((row) => row.slotStart.getTime()));
  const entries = [...sessions, ...freeRanges(input.slotStarts, booked, now)].sort(
    (a, b) => a.start.localeCompare(b.start),
  );
  return {
    timeZone,
    now: now.toISOString(),
    next: groupSessions(input.upcoming, now)[0] ?? null,
    entries,
    hasPublishedHours: input.slotStarts.length > 0 || sessions.length > 0,
    changes: recentChanges(input.changed, now),
  };
}
