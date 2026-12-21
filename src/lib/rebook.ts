/**
 * "Book again" (#382). The earlier massage type and place travel as link
 * parameters; the profile page keeps only what the masseur offers now.
 * Time, home address and note are never carried.
 */
import { isMassageTypeId } from "@/lib/massage-types";
import { isServicePlaceId } from "@/lib/service-places";

export const REBOOK_TYPE_PARAM = "type";
export const REBOOK_PLACE_PARAM = "place";

type Param = string | string[] | undefined;

function single(value: Param): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** Profile link with the earlier choice. Only standard ids are carried. */
export function buildRebookHref(
  profileHref: string,
  earlier: { massageType: string | null; servicePlace: string | null },
): string {
  const params = new URLSearchParams();
  if (earlier.massageType && isMassageTypeId(earlier.massageType)) {
    params.set(REBOOK_TYPE_PARAM, earlier.massageType);
  }
  if (earlier.servicePlace && isServicePlaceId(earlier.servicePlace)) {
    params.set(REBOOK_PLACE_PARAM, earlier.servicePlace);
  }
  const query = params.toString();
  return query ? `${profileHref}?${query}` : profileHref;
}

export type RebookPreset = {
  massageType: string;
  servicePlace: string;
  /** The link named a type or place that the masseur no longer offers. */
  typeDropped: boolean;
  placeDropped: boolean;
};

/** Keeps the values the masseur offers now and reports the ones that fell away. */
export function resolveRebookPreset(
  query: Record<string, Param>,
  offers: { massageTypes: readonly string[]; servicePlaces: readonly string[] },
): RebookPreset {
  const type = single(query[REBOOK_TYPE_PARAM]);
  const place = single(query[REBOOK_PLACE_PARAM]);
  const typeOffered =
    type !== "" && isMassageTypeId(type) && offers.massageTypes.includes(type);
  const placeOffered =
    place !== "" && isServicePlaceId(place) && offers.servicePlaces.includes(place);
  return {
    massageType: typeOffered ? type : "",
    servicePlace: placeOffered ? place : "",
    typeDropped: type !== "" && !typeOffered,
    placeDropped: place !== "" && !placeOffered,
  };
}
