/**
 * Pure rules for when a masseur is listed and when the public page is shown
 * (BR-010, #235). No database access, so unit tests can use it directly.
 */

export type ListedMasseurProfileFields = {
  nameEn?: string | null;
  nameUk?: string | null;
  cityPlaceId?: string | null;
  address?: string | null;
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
  | "address"
  | "phone"
  | "email"
  | "availability";

type ListingInput = ListedMasseurProfileFields & {
  hasAvailability?: boolean;
  _count?: { availabilitySlots?: number };
};

/**
 * Items missing for a listed profile: complete profile (BR-010), verified
 * email (#78) and at least one availability row ever. Blocking and deletion
 * are not gaps: the masseur cannot fix them.
 */
export function masseurListingGaps(user: ListingInput): ListingGap[] {
  const gaps: ListingGap[] = [];
  if (!(user.nameEn?.trim() || user.nameUk?.trim())) gaps.push("name");
  if (!user.cityPlaceId?.trim()) gaps.push("city");
  if (!user.address?.trim()) gaps.push("address");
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
