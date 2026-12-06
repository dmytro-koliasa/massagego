/** Where a masseur works (#282). Stored as a JSON string, like massage types. */

export const SERVICE_PLACE_IDS = [
  "home_visit",
  "private_office",
  "clinic",
  "sports_center",
] as const;

export type ServicePlaceId = (typeof SERVICE_PLACE_IDS)[number];

/** A list is enough; streets are not tied to a place type. */
export const MAX_ADDRESSES = 5;

/**
 * Canonical JSON for "home visit" and nothing else.
 * Listing SQL matches this exact string, so serialize in id order with no spaces.
 */
export const HOME_VISIT_ONLY_JSON = '["home_visit"]';

const servicePlaceIdSet = new Set<string>(SERVICE_PLACE_IDS);

export function isServicePlaceId(value: string): value is ServicePlaceId {
  return servicePlaceIdSet.has(value);
}

/** Known ids only, in the constant order, duplicates dropped. */
export function normalizeServicePlaces(
  values: readonly string[],
): ServicePlaceId[] {
  const selected = new Set(values.filter(isServicePlaceId));
  return SERVICE_PLACE_IDS.filter((id) => selected.has(id));
}

export function serializeServicePlaces(places: readonly string[]): string {
  return JSON.stringify(normalizeServicePlaces(places));
}

export function parseServicePlaces(
  raw: string | readonly string[] | null | undefined,
): ServicePlaceId[] {
  if (raw == null || raw === "" || raw === "[]") return [];
  if (typeof raw !== "string") return normalizeServicePlaces(raw);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeServicePlaces(
      parsed.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return [];
  }
}

/** Trimmed, non-empty lines, at most MAX_ADDRESSES. */
export function cleanAddresses(values: readonly string[]): string[] {
  const cleaned: string[] = [];
  for (const value of values) {
    const text = value.trim();
    if (!text) continue;
    cleaned.push(text);
    if (cleaned.length === MAX_ADDRESSES) break;
  }
  return cleaned;
}

/**
 * Any place other than a home visit needs a street.
 * No place selected is a different gap, not an address gap.
 */
export function placesRequireAddress(places: readonly string[]): boolean {
  return places.some((place) => place !== "home_visit");
}
