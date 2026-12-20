import { DateTime } from "luxon";
import { SLOT_MS } from "@/lib/booking-constants";

/** Pure time-off rules (#383), shared by server and browser. */

export const TIME_OFF_MAX_DAYS = 366;

export type Period = { start: Date | string; end: Date | string };

const ms = (value: Date | string) => new Date(value).getTime();

/** True when the hour that starts at `start` overlaps any period. */
export function isInTimeOff(start: Date | string, periods: readonly Period[]): boolean {
  const from = ms(start);
  return periods.some((period) => ms(period.start) < from + SLOT_MS && ms(period.end) > from);
}

export type TimeOffInput =
  | { mode: "days"; fromDate: string; toDate: string }
  | { mode: "hours"; fromDate: string; fromHour: number; toHour: number };

/** Wall-clock input in the masseur's zone to instants; null when it makes no sense. */
export function timeOffBounds(input: TimeOffInput, zone: string): { start: Date; end: Date } | null {
  const day = (value: string) => DateTime.fromISO(value, { zone }).startOf("day");
  const first = day(input.fromDate);
  if (!first.isValid) return null;
  let start: DateTime;
  let end: DateTime;
  if (input.mode === "days") {
    const last = day(input.toDate);
    if (!last.isValid || last < first || last.diff(first, "days").days >= TIME_OFF_MAX_DAYS) return null;
    start = first;
    end = last.plus({ days: 1 });
  } else {
    if (input.toHour <= input.fromHour) return null;
    start = first.set({ hour: input.fromHour });
    end = input.toHour === 24 ? first.plus({ days: 1 }) : first.set({ hour: input.toHour });
  }
  return end > start ? { start: start.toJSDate(), end: end.toJSDate() } : null;
}
