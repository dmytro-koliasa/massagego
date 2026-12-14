import {
  isPublicProfileVisible,
  masseurListingGaps,
  type ListingGap,
} from "@/lib/masseur-listing";
import { prisma } from "@/lib/prisma";

/** What the masseur sees in the "Profile visibility" block of the dashboard. */
export type OwnPublicProfileState = {
  enabled: boolean;
  slug: string | null;
  /** True when strangers can open the page right now. */
  visible: boolean;
  /** What is still missing for the page to appear (empty when none). */
  gaps: ListingGap[];
};

export async function getOwnPublicProfileState(
  userId: string,
): Promise<OwnPublicProfileState | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      publicProfileEnabled: true,
      slug: true,
      name: true,
      cityPlaceId: true,
      servicePlaces: true,
      massageTypes: true,
      professionLabels: true,
      homeVisitTravelNoteEn: true,
      homeVisitTravelNoteUk: true,
      phone: true,
      emailVerified: true,
      blockedAt: true,
      deletedAt: true,
      _count: { select: { availabilitySlots: true, addresses: true } },
    },
  });
  if (!user) return null;

  return {
    enabled: user.publicProfileEnabled,
    slug: user.slug,
    visible: isPublicProfileVisible(user),
    gaps: masseurListingGaps(user),
  };
}
