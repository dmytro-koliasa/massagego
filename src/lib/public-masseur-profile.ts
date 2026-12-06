import {
  listedMasseurWhere,
  nearestAvailabilityForMasseur,
  type NearestAvailability,
} from "@/lib/masseur-catalog";
import { parseMassageTypes, type MassageTypeValue } from "@/lib/massage-types";
import { prisma } from "@/lib/prisma";

/**
 * What a stranger may see on /masseur/<slug> (#235). Phone, address, email,
 * coordinates and the account id are deliberately absent: the query does not
 * select them, so they cannot leak into the HTML or the data sent to the
 * browser. Add a field here only after checking it against the spec.
 */
export type PublicMasseurProfile = {
  slug: string;
  nameEn: string | null;
  nameUk: string | null;
  image: string | null;
  descriptionEn: string | null;
  descriptionUk: string | null;
  massageTypes: MassageTypeValue[];
  /** Legacy free-text city, used when no canonical name is stored. */
  city: string | null;
  cityNameEn: string | null;
  cityNameUk: string | null;
  /** Null when the masseur has not set years of experience (#278). */
  yearsOfExperience: number | null;
  /** Shown only when true (#279). */
  acceptsChildren: boolean;
  galleryImages: { id: string; url: string; width: number; height: number }[];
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
    select: {
      slug: true,
      nameEn: true,
      nameUk: true,
      image: true,
      descriptionEn: true,
      descriptionUk: true,
      massageTypes: true,
      city: true,
      cityNameEn: true,
      cityNameUk: true,
      yearsOfExperience: true,
      acceptsChildren: true,
      galleryImages: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, url: true, width: true, height: true },
      },
    },
  });
  if (!user?.slug) return null;

  return {
    ...user,
    slug: user.slug,
    massageTypes: parseMassageTypes(user.massageTypes),
  };
}

/**
 * Nearest free time for a visible public page (#281). Selects only the
 * fields the slot search needs. The minute cache stores the next instant,
 * never phone, address or email. `null` when the page itself is not shown.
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
