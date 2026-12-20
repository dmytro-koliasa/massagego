import {
  listedMasseurWhere,
  nearestAvailabilityForMasseur,
  type NearestAvailability,
} from "@/lib/masseur-catalog";
import { parseCommunicationLanguages, type CommunicationLanguageValue } from "@/lib/communication-languages";
import { parseMassageTypes, type MassageTypeValue } from "@/lib/massage-types";
import {
  parseProfessionLabels,
  type ProfessionLabelId,
} from "@/lib/profession-labels";
import { parseServicePlaces, type ServicePlaceId } from "@/lib/service-places";
import { listedCardSelect } from "@/lib/listed-masseur-card-select";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_MASSEUR_TIME_ZONE } from "@/lib/booking-constants";
import { listMasseurReviews } from "@/lib/reviews/queries";
import {
  parseSocialLinks,
  socialNetworksPublic,
  type SocialNetworkId,
} from "@/lib/social-links";

/**
 * What a stranger may see on /masseur/<slug> (#235). Phone, address, email,
 * coordinates and the account id are deliberately absent: the query does not
 * select them, so they cannot leak into the HTML or the data sent to the
 * browser. Add a field here only after checking it against the spec.
 * Social URLs are also omitted for guests (#310) — only network ids.
 */
export type PublicMasseurProfile = {
  slug: string;
  name: string | null;
  image: string | null;
  descriptionEn: string | null;
  descriptionUk: string | null;
  communicationLanguages: CommunicationLanguageValue[];
  massageTypes: MassageTypeValue[];
  /** Legacy free-text city, used when no canonical name is stored. */
  city: string | null;
  cityNameEn: string | null;
  cityNameUk: string | null;
  /** Null when the masseur has not set years of experience (#278). */
  yearsOfExperience: number | null;
  /** True when the masseur accepts children (#279). */
  acceptsChildren: boolean;
  /** Place types only. Street addresses are not on this type (#282). */
  servicePlaces: ServicePlaceId[];
  /** Professions the masseur states (#285). Empty is not listed. */
  professionLabels: ProfessionLabelId[];
  galleryImages: { id: string; url: string; width: number; height: number }[];
  /** Networks only — never URLs (#310). */
  socialNetworks: SocialNetworkId[];
};

/**
 * The public profile for a slug, or `null` when there is no visible page:
 * unknown slug, switch off, incomplete profile, blocked or deleted masseur.
 * Completeness is decided in the database with the same fragment as the
 * catalog (`listedMasseurWhere`), so phone and address are never read.
 */
export async function getPublicMasseurProfile(
  slug: string,
): Promise<PublicMasseurProfile | null> {
  const user = await prisma.user.findFirst({
    where: {
      AND: [
        { portal: "masseur", slug, publicProfileEnabled: true },
        listedMasseurWhere,
      ],
    },
    select: listedCardSelect,
  });
  if (!user?.slug) return null;

  const profile = toPublicMasseurProfile(user);
  return profile.massageTypes.length ? profile : null;
}

/** The card fields, also used by the owner's preview (#384). */
function toPublicMasseurProfile(
  user: Prisma.UserGetPayload<{ select: typeof listedCardSelect }>,
): PublicMasseurProfile {
  const { socialLinks: rawSocialLinks, ...rest } = user;

  return {
    ...rest,
    slug: user.slug ?? "",
    communicationLanguages: parseCommunicationLanguages(user.communicationLanguages),
    massageTypes: parseMassageTypes(user.massageTypes),
    servicePlaces: parseServicePlaces(user.servicePlaces),
    professionLabels: parseProfessionLabels(user.professionLabels),
    socialNetworks: socialNetworksPublic(parseSocialLinks(rawSocialLinks)).map(
      (row) => row.network,
    ),
  };
}

/**
 * The signed-in masseur's own card from saved data, whether or not the page is
 * public or complete (#384). Same fields as the public page.
 */
export async function getOwnPreview(userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, portal: "masseur", deletedAt: null, blockedAt: null },
    select: { ...listedCardSelect, timezone: true, bookingLeadHours: true },
  });
  if (!user) return null;
  const { timezone, bookingLeadHours, ...card } = user;
  const [availability, reviews] = await Promise.all([
    nearestAvailabilityForMasseur({ id: userId, timezone, bookingLeadHours }),
    listMasseurReviews(userId, { timeZone: timezone ?? DEFAULT_MASSEUR_TIME_ZONE, viewerId: null }),
  ]);
  return { profile: toPublicMasseurProfile(card), availability, reviews };
}

/** Slugs and last change of every visible page, for the sitemap. */
export async function listPublicMasseurPages(): Promise<
  { slug: string; updatedAt: Date }[]
> {
  const users = await prisma.user.findMany({
    where: {
      AND: [
        { portal: "masseur", publicProfileEnabled: true, slug: { not: null } },
        listedMasseurWhere,
      ],
    },
    select: { slug: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
    // A sitemap file may list at most 50,000 URLs.
    take: 50_000,
  });
  return users.flatMap((user) =>
    user.slug ? [{ slug: user.slug, updatedAt: user.updatedAt }] : [],
  );
}

/**
 * Nearest bookable time for a visible public card (#281).
 * Selects id, time zone and lead time only, and returns the two labels.
 * Phone, address and email are not read. The instant is cached for about a minute.
 */
export async function getPublicNearestAvailability(
  slug: string,
): Promise<NearestAvailability | null> {
  const user = await prisma.user.findFirst({
    where: {
      AND: [
        { portal: "masseur", slug, publicProfileEnabled: true },
        listedMasseurWhere,
      ],
    },
    select: { id: true, timezone: true, bookingLeadHours: true },
  });
  if (!user) return null;
  return nearestAvailabilityForMasseur(user);
}
