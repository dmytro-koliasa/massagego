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

export function buildClientCatalogHref(options: {
  city: string;
  page: number;
  filters?: CatalogFilters;
  view?: CatalogView;
}): string {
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
  const qs = params.toString();
  return qs ? `/client/dashboard?${qs}` : "/client/dashboard";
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
