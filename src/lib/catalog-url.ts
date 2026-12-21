/**
 * Client/server helpers for catalog URL state (#207 AD-3, #391).
 * City identifiers match GET /api/masseurs (`all`, `id:…`, `name:…`).
 */
import {
  catalogFilterParams,
  EMPTY_CATALOG_FILTERS,
  parseCatalogFilters,
  parseCatalogView,
  type CatalogFilters,
  type CatalogParams,
  type CatalogView,
} from "@/lib/catalog-filters";

/** Dashboard “Available masseurs” section; used by booking back-link `?focus=`. */
export const CLIENT_MASSEURS_FOCUS_ID = "client-masseurs";

type CatalogHrefOptions = {
  city: string;
  page: number;
  filters?: CatalogFilters;
  view?: CatalogView;
};

function catalogQuery(options: CatalogHrefOptions): URLSearchParams {
  const params = new URLSearchParams();
  const city = options.city.trim();
  if (city === "all") {
    params.set("city", "all");
  } else if (city) {
    params.set("city", city);
  }
  for (const [key, value] of catalogFilterParams(
    options.filters ?? EMPTY_CATALOG_FILTERS,
  )) {
    params.set(key, value);
  }
  if (options.view === "table") params.set("view", "table");
  if (options.page > 1) {
    params.set("page", String(options.page));
  }
  return params;
}

export function buildClientCatalogHref(options: CatalogHrefOptions): string {
  const qs = catalogQuery(options).toString();
  return qs ? `/client/dashboard?${qs}` : "/client/dashboard";
}

/** Query that a card link puts on the profile URL (#391): the catalog state as it is now. */
export function buildCatalogProfileHref(
  slug: string,
  options: CatalogHrefOptions,
): string {
  const qs = catalogQuery(options).toString();
  const base = `/client/masseur/${encodeURIComponent(slug)}`;
  return qs ? `${base}?${qs}` : base;
}

/** Query parameter of the dashboard that names the card to scroll back to. */
export const CATALOG_CARD_PARAM = "card";
const CARD_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Back link of a profile: rebuilds the catalog state through the same validator as the
 * catalog page, so only known parameters survive, and names the card to return to.
 */
export function buildCatalogBackHref(
  input: CatalogParams,
  cardId: string,
  now: Date = new Date(),
): string {
  const parsed = parseCatalogSearchParams(input, now);
  const pageNumber = Number.parseInt(parsed.page ?? "", 10);
  const city = parsed.city && parsed.city.length <= 200 ? parsed.city : "";
  const base = buildClientCatalogHref({
    city,
    page: Number.isInteger(pageNumber) && pageNumber > 0 && pageNumber <= 10_000 ? pageNumber : 1,
    filters: parsed.filters,
    view: parsed.view,
  });
  const url = new URL(base, "http://local");
  url.searchParams.set("focus", CLIENT_MASSEURS_FOCUS_ID);
  if (CARD_ID.test(cardId)) url.searchParams.set(CATALOG_CARD_PARAM, cardId);
  return `${url.pathname}${url.search}`;
}

export function parseCatalogSearchParams(
  input: CatalogParams,
  now: Date = new Date(),
): {
  city: string | null;
  page: string | null;
  view: CatalogView;
  filters: CatalogFilters;
} {
  const one = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value)?.trim() || null;
  return {
    city: one(input.city),
    page: one(input.page),
    view: parseCatalogView(input.view),
    filters: parseCatalogFilters(input, now),
  };
}
