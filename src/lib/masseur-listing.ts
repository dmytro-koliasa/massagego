/**
 * Pure rules for when a masseur is listed and when the public page is shown
 * (BR-010, #235, #282). No database access, so unit tests can use it directly.
 */

import { hasHomeVisitTravelNotes } from "@/lib/home-visit-rules";
import { parseMassageTypes } from "@/lib/massage-types";
import { parseProfessionLabels } from "@/lib/profession-labels";
import {
  parseServicePlaces,
  placesRequireAddress,
} from "@/lib/service-places";

export type ListedMasseurProfileFields = {
  /** Canonical person name (#315). Required so callers cannot forget to select it. */
  name: string | null;
  cityPlaceId?: string | null;
  /** Raw JSON, or already-parsed place ids (#282). */
  servicePlaces?: string | readonly string[] | null;
  /** Stored JSON. Required so a listing query cannot silently omit it. */
  massageTypes: string;
  /** Raw JSON, or already-parsed profession ids (#285). */
  professionLabels?: string | readonly string[] | null;
  /** Address rows, plain strings, or a count. Any one of them is enough. */
  addresses?: readonly ({ text?: string | null } | string)[] | null;
  addressCount?: number;
  /** Home-visit travel notes (#298). Both required when places include home_visit. */
  homeVisitTravelNoteEn?: string | null;
  homeVisitTravelNoteUk?: string | null;
  phone?: string | null;
  /** Required for catalog publication (#78); login still allowed when null. */
  emailVerified?: Date | string | null;
  /** Blocked or deleted masseurs must not look bookable (#133). */
  blockedAt?: Date | string | null;
  deletedAt?: Date | string | null;
};

/** What a masseur still has to provide to be listed. */
export type ListingGap =
  | "name"
  | "city"
  | "service_place"
  | "profession"
  | "address"
  | "home_visit_travel_note"
  | "massage_type"
  | "phone"
  | "email"
  | "availability";

type ListingInput = ListedMasseurProfileFields & {
  hasAvailability?: boolean;
  _count?: { availabilitySlots?: number; addresses?: number };
};

function hasListedAddress(user: ListingInput): boolean {
  if ((user.addressCount ?? 0) > 0) return true;
  if ((user._count?.addresses ?? 0) > 0) return true;
  if (!user.addresses) return false;
  return user.addresses.some((entry) => {
    const text = typeof entry === "string" ? entry : entry.text;
    return Boolean(text?.trim());
  });
}

/**
 * Items missing for a listed profile: complete profile (BR-010), verified
 * email (#78) and at least one availability row ever. Blocking and deletion
 * are not gaps: the masseur cannot fix them.
 */
export function masseurListingGaps(user: ListingInput): ListingGap[] {
  const gaps: ListingGap[] = [];
  if (!user.name?.trim()) gaps.push("name");
  if (!user.cityPlaceId?.trim()) gaps.push("city");
  if (parseProfessionLabels(user.professionLabels).length === 0) {
    gaps.push("profession");
  }
  const places = parseServicePlaces(user.servicePlaces);
  if (places.length === 0) gaps.push("service_place");
  else if (placesRequireAddress(places) && !hasListedAddress(user)) {
    gaps.push("address");
  }
  if (parseMassageTypes(user.massageTypes).length === 0) {
    gaps.push("massage_type");
  }
  if (
    places.includes("home_visit") &&
    !hasHomeVisitTravelNotes(
      user.homeVisitTravelNoteEn,
      user.homeVisitTravelNoteUk,
    )
  ) {
    gaps.push("home_visit_travel_note");
  }
  if (!user.phone?.trim()) gaps.push("phone");
  if (!user.emailVerified) gaps.push("email");
  const hasAvailability =
    user.hasAvailability === true ||
    (user._count?.availabilitySlots ?? 0) > 0;
  if (!hasAvailability) gaps.push("availability");
  return gaps;
}

/**
 * The public page `/masseur/<slug>` exists only when the masseur switched it
 * on, has a slug, is listed and is neither blocked nor deleted (#235).
 */
export function isPublicProfileVisible(
  user: ListingInput & {
    publicProfileEnabled?: boolean | null;
    slug?: string | null;
  },
): boolean {
  if (!user.publicProfileEnabled) return false;
  if (!user.slug?.trim()) return false;
  if (user.blockedAt || user.deletedAt) return false;
  return masseurListingGaps(user).length === 0;
}
