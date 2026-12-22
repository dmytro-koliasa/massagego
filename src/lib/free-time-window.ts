import { DateTime } from "luxon";
import { SLOT_MS } from "@/lib/booking-constants";

/** Limits of a free-time subscription (#386). */
export const FREE_TIME_MAX_ACTIVE = 10;
export const FREE_TIME_MAX_TERM_DAYS = 30;
export const FREE_TIME_MIN_GAP_MS = 6 * 60 * 60 * 1000;
export const FREE_TIME_MAX_WINDOWS = 5;
export const FREE_TIME_MAX_REPORTED = 200;

export type FreeTimeConditions = {
  /** First and last day, `yyyy-mm-dd` in the masseur's zone. */
  dateFrom: string;
  dateTo: string;
  /** Minutes from midnight in the masseur's zone: [fromMinute, toMinute). */
  fromMinute: number;
  toMinute: number;
  /** Hours in a row a home visit needs; 1 when the client does not ask for one. */
  minRun: number;
};

export type FreeTimeWindow = { start: Date; hours: number };

/**
 * Runs of adjacent free hours that fit the conditions: the day is inside the
 * range, every hour of the run lies in the time of day, and the run is long
 * enough. `freeStarts` must already be bookable (lead time, window, not booked,
 * not in time off). Sorted by start.
 */
export function matchingWindows(
  freeStarts: Date[],
  zone: string,
  conditions: FreeTimeConditions,
): FreeTimeWindow[] {
  const fits = (start: Date) => {
    const local = DateTime.fromJSDate(start, { zone });
    const day = local.toISODate();
    if (!day || day < conditions.dateFrom || day > conditions.dateTo) return false;
    const minute = local.hour * 60 + local.minute;
    return minute >= conditions.fromMinute && minute + 60 <= conditions.toMinute;
  };
  const times = [...new Set(freeStarts.filter(fits).map((start) => start.getTime()))].sort(
    (a, b) => a - b,
  );
  const windows: FreeTimeWindow[] = [];
  for (const time of times) {
    const last = windows[windows.length - 1];
    if (last && last.start.getTime() + last.hours * SLOT_MS === time) {
      last.hours += 1;
    } else {
      windows.push({ start: new Date(time), hours: 1 });
    }
  }
  return windows.filter((window) => window.hours >= Math.max(1, conditions.minRun));
}

export type FreeTimeDecision = {
  /** Windows to name in the notice (at most {@link FREE_TIME_MAX_WINDOWS}). */
  notify: FreeTimeWindow[];
  /** Reported starts to store (past ones dropped, bounded). */
  reported: string[];
};

/**
 * Which windows to announce now. Nothing goes out when every matching window was
 * already reported, or when the last notice is less than six hours old; windows
 * that appear meanwhile wait for the next notice.
 */
export function decideNotice(input: {
  windows: FreeTimeWindow[];
  reported: string[];
  lastNotifiedAt: Date | null;
  now: Date;
}): FreeTimeDecision {
  const { windows, now } = input;
  const alive = input.reported.filter((iso) => new Date(iso).getTime() > now.getTime());
  const known = new Set(input.reported);
  const fresh = windows.filter((window) => !known.has(window.start.toISOString()));
  const recent =
    input.lastNotifiedAt !== null &&
    now.getTime() - input.lastNotifiedAt.getTime() < FREE_TIME_MIN_GAP_MS;
  if (fresh.length === 0 || recent) {
    return { notify: [], reported: alive.slice(-FREE_TIME_MAX_REPORTED) };
  }
  const notify = fresh.slice(0, FREE_TIME_MAX_WINDOWS);
  return {
    notify,
    reported: [...alive, ...notify.map((window) => window.start.toISOString())].slice(
      -FREE_TIME_MAX_REPORTED,
    ),
  };
}

/** When a subscription ends: the end of its last day, but within 30 days of `now`. */
export function subscriptionExpiry(dateTo: string, zone: string, now: Date): Date {
  const endOfRange = DateTime.fromISO(dateTo, { zone }).endOf("day").toJSDate();
  const cap = new Date(now.getTime() + FREE_TIME_MAX_TERM_DAYS * 24 * 60 * 60 * 1000);
  return endOfRange.getTime() < cap.getTime() ? endOfRange : cap;
}
