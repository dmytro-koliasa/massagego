/**
 * Catalog filters (#391). The URL is the single source of state; this module
 * validates it, so the page, `GET /api/masseurs` and links all agree.
 */
import { DateTime } from "luxon";
import { CLIENT_BOOKING_WINDOW_DAYS } from "@/lib/booking-constants";
import {
  COMMUNICATION_LANGUAGE_CATALOG,
  isCommunicationLanguageId,
  type CommunicationLanguageId,
} from "@/lib/communication-languages";
import { isMassageTypeId, MASSAGE_TYPE_IDS, type MassageTypeId } from "@/lib/massage-types";
import { isServicePlaceId, SERVICE_PLACE_IDS, type ServicePlaceId } from "@/lib/service-places";

export const CATALOG_NAME_MIN = 2;
export const CATALOG_NAME_MAX = 60;
/** "Next 7 days" window (decision 4). */
export const CATALOG_SOON_DAYS = 7;

export type CatalogFilters = {
  /** YYYY-MM-DD in the masseur's time zone. */
  date: string | null;
  /** HH:mm start of the range; the range holds start times. */
  from: string | null;
  /** HH:mm, exclusive. */
  to: string | null;
  types: MassageTypeId[];
  places: ServicePlaceId[];
  langs: CommunicationLanguageId[];
  kids: boolean;
  q: string;
  soon: boolean;
  /** Mode, not a condition: only the client's favorites (#381). */
  fav: boolean;
};

export type CatalogView = "grid" | "table";

export const EMPTY_CATALOG_FILTERS: CatalogFilters = {
  date: null,
  from: null,
  to: null,
  types: [],
  places: [],
  langs: [],
  kids: false,
  q: "",
  soon: false,
  fav: false,
};

export type CatalogParams = Record<string, string | string[] | undefined>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function list<T extends string>(
  value: string | string[] | undefined,
  isKnown: (item: string) => item is T,
): T[] {
  const result: T[] = [];
  for (const item of first(value).split(",")) {
    const id = item.trim();
    if (isKnown(id) && !result.includes(id)) result.push(id);
  }
  return result;
}

/** Order of the ids in the reference lists, so one state has one URL. */
function inOrder<T extends string>(values: T[], reference: readonly T[]): T[] {
  return reference.filter((id) => values.includes(id));
}

const LANGUAGE_IDS = Object.keys(
  COMMUNICATION_LANGUAGE_CATALOG,
) as CommunicationLanguageId[];

/**
 * Unknown or malformed values are dropped. A time range needs a date; a date
 * more than a day in the past or beyond the booking window is ignored (the
 * exact check against each masseur's own zone happens with the slots).
 */
export function parseCatalogFilters(
  params: CatalogParams,
  now: Date = new Date(),
): CatalogFilters {
  let date: string | null = first(params.date);
  const parsed = DATE.test(date) ? DateTime.fromISO(date, { zone: "utc" }) : null;
  const today = DateTime.fromJSDate(now, { zone: "utc" }).startOf("day");
  if (
    !parsed?.isValid ||
    parsed < today.minus({ days: 1 }) ||
    parsed > today.plus({ days: CLIENT_BOOKING_WINDOW_DAYS + 1 })
  ) {
    date = null;
  }

  let from: string | null = date ? first(params.from) : null;
  let to: string | null = date ? first(params.to) : null;
  if (from && !TIME.test(from)) from = null;
  if (to && !TIME.test(to)) to = null;
  if (from && to && to <= from) to = null;

  const q = first(params.q).replace(/\s+/g, " ").slice(0, CATALOG_NAME_MAX).trim();

  return {
    date,
    from: from || null,
    to: to || null,
    types: inOrder(list(params.types, isMassageTypeId), MASSAGE_TYPE_IDS),
    places: inOrder(list(params.places, isServicePlaceId), SERVICE_PLACE_IDS),
    langs: inOrder(list(params.langs, isCommunicationLanguageId), LANGUAGE_IDS),
    kids: first(params.kids) === "1",
    q: q.length >= CATALOG_NAME_MIN ? q : "",
    soon: first(params.soon) === "1",
    fav: first(params.fav) === "1",
  };
}

export function parseCatalogView(value: string | string[] | undefined): CatalogView {
  return first(value) === "table" ? "table" : "grid";
}

/** Query parameters of the filters, in a fixed order. */
export function catalogFilterParams(filters: CatalogFilters): [string, string][] {
  const out: [string, string][] = [];
  if (filters.fav) out.push(["fav", "1"]);
  if (filters.date) {
    out.push(["date", filters.date]);
    if (filters.from) out.push(["from", filters.from]);
    if (filters.to) out.push(["to", filters.to]);
  }
  if (filters.types.length) out.push(["types", filters.types.join(",")]);
  if (filters.places.length) out.push(["places", filters.places.join(",")]);
  if (filters.langs.length) out.push(["langs", filters.langs.join(",")]);
  if (filters.kids) out.push(["kids", "1"]);
  if (filters.q) out.push(["q", filters.q]);
  if (filters.soon) out.push(["soon", "1"]);
  return out;
}

export type CatalogCondition =
  | { key: "date" }
  | { key: "types" | "places" | "langs"; value: string }
  | { key: "kids" | "q" | "soon" };

/** One removable condition per chip. */
export function catalogConditions(filters: CatalogFilters): CatalogCondition[] {
  return [
    ...(filters.date ? [{ key: "date" } as const] : []),
    ...filters.types.map((value) => ({ key: "types", value }) as const),
    ...filters.places.map((value) => ({ key: "places", value }) as const),
    ...filters.langs.map((value) => ({ key: "langs", value }) as const),
    ...(filters.kids ? [{ key: "kids" } as const] : []),
    ...(filters.q ? [{ key: "q" } as const] : []),
    ...(filters.soon ? [{ key: "soon" } as const] : []),
  ];
}

export function removeCatalogCondition(
  filters: CatalogFilters,
  condition: CatalogCondition,
): CatalogFilters {
  switch (condition.key) {
    case "date":
      return { ...filters, date: null, from: null, to: null };
    case "types":
    case "places":
    case "langs":
      return {
        ...filters,
        [condition.key]: (filters[condition.key] as string[]).filter(
          (id) => id !== condition.value,
        ),
      };
    case "kids":
      return { ...filters, kids: false };
    case "q":
      return { ...filters, q: "" };
    case "soon":
      return { ...filters, soon: false };
  }
}

export function hasCatalogFilters(filters: CatalogFilters): boolean {
  return catalogConditions(filters).length > 0;
}
