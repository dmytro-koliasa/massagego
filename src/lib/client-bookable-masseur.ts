import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { parseHomeVisitMinHours, type HomeVisitMinHours } from "@/lib/home-visit-rules";
import { bookableMasseurSelect } from "@/lib/listed-masseur-card-select";
import { listedMasseurWhere } from "@/lib/masseur-catalog";
import { parseCommunicationLanguages, type CommunicationLanguageValue } from "@/lib/communication-languages";
import { parseMassageTypes, type MassageTypeValue } from "@/lib/massage-types";
import {
  parseProfessionLabels,
  type ProfessionLabelId,
} from "@/lib/profession-labels";
import { prisma } from "@/lib/prisma";
import { parseServicePlaces, type ServicePlaceId } from "@/lib/service-places";
import { parseSocialLinks, type SocialLink } from "@/lib/social-links";

/**
 * Masseur a signed-in client may open on /client/masseur/[slug] (#336).
 * Unlisted, blocked, and deleted rows are not read: phone, street address,
 * and social URLs never leave the database for those accounts.
 */
export type ClientBookableMasseur = {
  id: string;
  slug: string;
  name: string | null;
  image: string | null;
  descriptionEn: string | null;
  descriptionUk: string | null;
  communicationLanguages: CommunicationLanguageValue[];
  massageTypes: MassageTypeValue[];
  city: string | null;
  cityNameEn: string | null;
  cityNameUk: string | null;
  yearsOfExperience: number | null;
  acceptsChildren: boolean;
  servicePlaces: ServicePlaceId[];
  professionLabels: ProfessionLabelId[];
  addresses: string[];
  phone: string | null;
  socialLinks: SocialLink[];
  galleryImages: { id: string; url: string; width: number; height: number }[];
  timezone: string;
  bookingLeadHours: number;
  homeVisitMinHours: HomeVisitMinHours;
  homeVisitTravelNoteEn: string | null;
  homeVisitTravelNoteUk: string | null;
};

function toBookable(
  user: Prisma.UserGetPayload<{ select: typeof bookableMasseurSelect }>,
): ClientBookableMasseur | null {
  if (!user.slug) return null;
  const massageTypes = parseMassageTypes(user.massageTypes);
  if (!massageTypes.length) return null;
  return {
    id: user.id,
    slug: user.slug,
    name: user.name,
    image: user.image,
    descriptionEn: user.descriptionEn,
    descriptionUk: user.descriptionUk,
    communicationLanguages: parseCommunicationLanguages(user.communicationLanguages),
    massageTypes,
    city: user.city,
    cityNameEn: user.cityNameEn,
    cityNameUk: user.cityNameUk,
    yearsOfExperience: user.yearsOfExperience,
    acceptsChildren: user.acceptsChildren,
    servicePlaces: parseServicePlaces(user.servicePlaces),
    professionLabels: parseProfessionLabels(user.professionLabels),
    addresses: user.addresses.map((row) => row.text),
    phone: user.phone,
    socialLinks: parseSocialLinks(user.socialLinks),
    galleryImages: user.galleryImages,
    timezone: user.timezone,
    bookingLeadHours: user.bookingLeadHours,
    homeVisitMinHours: parseHomeVisitMinHours(user.homeVisitMinHours),
    homeVisitTravelNoteEn: user.homeVisitTravelNoteEn,
    homeVisitTravelNoteUk: user.homeVisitTravelNoteUk,
  };
}

async function findListed(where: Prisma.UserWhereInput) {
  return prisma.user.findFirst({
    where: { AND: [where, listedMasseurWhere] },
    select: bookableMasseurSelect,
  });
}

/**
 * Listed masseur for the signed-in booking page, or null.
 * Slug is preferred; a stored id still resolves while the account is listed.
 */
export async function getClientBookableMasseur(
  slugOrId: string,
): Promise<ClientBookableMasseur | null> {
  const key = slugOrId.trim();
  if (!key) return null;

  const bySlug = await findListed({ portal: "masseur", slug: key });
  const user = bySlug ?? (await findListed({ portal: "masseur", id: key }));
  if (!user) return null;
  return toBookable(user);
}
