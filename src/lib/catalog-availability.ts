import { DateTime } from "luxon";
import { CATALOG_SOON_DAYS, type CatalogFilters } from "@/lib/catalog-filters";
import { parseHomeVisitMinHours } from "@/lib/home-visit-rules";
import { resolveTimeZone } from "@/lib/masseur-time";
import type { ServicePlaceId } from "@/lib/service-places";

/**
 * Window of start times for the date and "next 7 days" filters, in the
 * masseur's own time zone (decisions 2 and 4). `null` means no time filter.
 * A date and "next 7 days" together mean the overlap.
 */
export function catalogAvailabilityWindow(
  filters: Pick<CatalogFilters, "date" | "from" | "to" | "soon">,
  timezone: string | null,
  now: Date,
): { from: Date; to: Date } | null {
  const zone = resolveTimeZone(timezone);
  let from: Date | null = null;
  let to: Date | null = null;

  if (filters.date) {
    const day = DateTime.fromISO(filters.date, { zone }).startOf("day");
    const at = (time: string | null, fallback: DateTime) => {
      if (!time) return fallback;
      const [hour, minute] = time.split(":").map(Number);
      return day.set({ hour, minute });
    };
    from = at(filters.from, day).toJSDate();
    to = at(filters.to, day.plus({ days: 1 })).toJSDate();
  }
  if (filters.soon) {
    const soonTo = new Date(now.getTime() + CATALOG_SOON_DAYS * 24 * 60 * 60 * 1000);
    from = from && from > now ? from : now;
    to = to && to < soonTo ? to : soonTo;
  }
  return from && to ? { from, to } : null;
}

/**
 * One hour is enough when the masseur offers a place other than a home visit
 * that the place filter allows; otherwise a home visit needs its own minimum
 * of continuous hours (assumption A-3).
 */
export function catalogMinHours(
  offered: readonly ServicePlaceId[],
  filterPlaces: readonly ServicePlaceId[],
  homeVisitMinHours: number | null | undefined,
): number {
  const offersOther = offered.some(
    (place) =>
      place !== "home_visit" &&
      (filterPlaces.length === 0 || filterPlaces.includes(place)),
  );
  return offersOther ? 1 : parseHomeVisitMinHours(homeVisitMinHours);
}
