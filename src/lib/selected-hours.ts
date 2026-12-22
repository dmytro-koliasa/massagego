import { SLOT_MS } from "@/lib/booking-constants";

/** Longest availability window asked for in one request (the API allows 45 days). */
const CHECK_SPAN_MS = 40 * 24 * 60 * 60 * 1000;

/** Chosen hour starts, unique and sorted by time; unparsable values are dropped. */
export function sortHourStarts(starts: Iterable<string>): string[] {
  return [...new Set(starts)]
    .filter((start) => Number.isFinite(new Date(start).getTime()))
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
}

/**
 * Time ranges that together cover every chosen hour, each short enough for one
 * availability request. Hours far apart (e.g. two months) get separate ranges.
 */
export function availabilityRangesFor(
  starts: Iterable<string>,
): { from: string; to: string }[] {
  const sorted = sortHourStarts(starts).map((start) => new Date(start).getTime());
  const ranges: { from: number; to: number }[] = [];
  for (const time of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && time + SLOT_MS - last.from <= CHECK_SPAN_MS) {
      last.to = time + SLOT_MS;
    } else {
      ranges.push({ from: time, to: time + SLOT_MS });
    }
  }
  return ranges.map((range) => ({
    from: new Date(range.from).toISOString(),
    to: new Date(range.to).toISOString(),
  }));
}

/** Split the choice into hours that are still free and hours that are not. */
export function splitByFreeHours(
  chosen: Iterable<string>,
  freeStarts: Iterable<string>,
): { kept: string[]; lost: string[] } {
  const free = new Set(
    [...freeStarts].map((start) => new Date(start).getTime()),
  );
  const sorted = sortHourStarts(chosen);
  return {
    kept: sorted.filter((start) => free.has(new Date(start).getTime())),
    lost: sorted.filter((start) => !free.has(new Date(start).getTime())),
  };
}
