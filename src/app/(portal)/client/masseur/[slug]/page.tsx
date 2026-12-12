import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth/client";
import { PublicMasseurGallery } from "@/components/public-masseur-gallery";
import {
  isMasseurListed,
  nearestAvailabilityForMasseur,
} from "@/lib/masseur-catalog";
import { parseHomeVisitMinHours } from "@/lib/home-visit-rules";
import { readLocaleCookie } from "@/lib/i18n/routing";
import { portalHomePath } from "@/lib/portals";
import { userHasPortal } from "@/lib/portals.server";
import { parseMassageTypes } from "@/lib/massage-types";
import { parseProfessionLabels } from "@/lib/profession-labels";
import { parseServicePlaces } from "@/lib/service-places";
import { parseSocialLinks } from "@/lib/social-links";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { MasseurBookingView } from "@/components/masseur-booking-view";
import { listMasseurReviews } from "@/lib/reviews/queries";

type PageProps = {
  params: Promise<{ slug: string }>;
};

const masseurSelect = {
  id: true,
  slug: true,
  name: true,
  image: true,
  descriptionEn: true,
  descriptionUk: true,
  massageTypes: true,
  city: true,
  cityNameEn: true,
  cityNameUk: true,
  cityPlaceId: true,
  yearsOfExperience: true,
  acceptsChildren: true,
  servicePlaces: true,
  homeVisitMinHours: true,
  homeVisitTravelNoteEn: true,
  homeVisitTravelNoteUk: true,
  professionLabels: true,
  socialLinks: true,
  addresses: {
    orderBy: { sortOrder: "asc" },
    select: { text: true },
  },
  phone: true,
  timezone: true,
  bookingLeadHours: true,
  emailVerified: true,
  blockedAt: true,
  deletedAt: true,
  galleryImages: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      url: true,
      width: true,
      height: true,
    },
  },
  _count: { select: { availabilitySlots: true, addresses: true } },
} satisfies Prisma.UserSelect;

export default async function MasseurBookingPage({ params }: PageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect(portalHomePath("client"));
  }

  const allowed = await userHasPortal(session.user.id, "client");
  if (!allowed) {
    redirect(portalHomePath("client"));
  }

  const { slug } = await params;

  const masseur =
    (await prisma.user.findFirst({
      where: { portal: "masseur", slug },
      select: masseurSelect,
    })) ??
    // Back-compat: old cuid links still open the profile.
    (await prisma.user.findFirst({
      where: { portal: "masseur", id: slug },
      select: masseurSelect,
    }));

  if (!masseur) {
    notFound();
  }

  // Prefer the canonical slug URL when opened via id.
  if (masseur.slug && masseur.slug !== slug) {
    redirect(`/client/masseur/${masseur.slug}`);
  }

  const {
    galleryImages,
    _count,
    cityPlaceId,
    emailVerified,
    blockedAt,
    deletedAt,
    timezone,
    bookingLeadHours,
    addresses,
    servicePlaces,
    professionLabels,
    socialLinks: rawSocialLinks,
    ...profile
  } = masseur;
  const homeVisitMinHours = parseHomeVisitMinHours(masseur.homeVisitMinHours);
  const offersHomeVisit = parseServicePlaces(servicePlaces).includes(
    "home_visit",
  );
  const [availability, homeVisitAvailability] = await Promise.all([
    nearestAvailabilityForMasseur({
      id: masseur.id,
      timezone,
      bookingLeadHours,
    }),
    offersHomeVisit
      ? nearestAvailabilityForMasseur(
          {
            id: masseur.id,
            timezone,
            bookingLeadHours,
          },
          new Date(),
          homeVisitMinHours,
        )
      : Promise.resolve(null),
  ]);
  const listed = isMasseurListed({
    name: masseur.name,
    cityPlaceId,
    servicePlaces: masseur.servicePlaces,
    professionLabels: masseur.professionLabels,
    addresses: masseur.addresses,
    homeVisitTravelNoteEn: masseur.homeVisitTravelNoteEn,
    homeVisitTravelNoteUk: masseur.homeVisitTravelNoteUk,
    phone: masseur.phone,
    emailVerified,
    blockedAt,
    deletedAt,
    _count,
  });

  const [clientUser, reviews] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        name: true,
        phone: true,
        blockedAt: true,
        deletedAt: true,
      },
    }),
    listMasseurReviews(masseur.id, {
      timeZone: timezone,
      viewerId: session.user.id,
    }),
  ]);

  const cookieStore = await cookies();
  const locale = readLocaleCookie(
    cookieStore.get("serein-locale")?.value,
  );

  return (
    <MasseurBookingView
      masseur={{
        ...profile,
        massageTypes: parseMassageTypes(profile.massageTypes),
        servicePlaces: parseServicePlaces(servicePlaces),
        professionLabels: parseProfessionLabels(professionLabels),
        socialLinks: parseSocialLinks(rawSocialLinks),
        addresses: addresses.map((row) => row.text),
        galleryImages,
        homeVisitMinHours,
        homeVisitTravelNoteEn: masseur.homeVisitTravelNoteEn,
        homeVisitTravelNoteUk: masseur.homeVisitTravelNoteUk,
      }}
      listed={listed}
      availability={availability}
      homeVisitAvailability={homeVisitAvailability}
      clientProfile={{
        name: clientUser?.name ?? null,
        phone: clientUser?.phone ?? null,
      }}
      reviews={reviews}
      canWrite={!clientUser?.blockedAt && !clientUser?.deletedAt}
      gallery={
        <PublicMasseurGallery images={galleryImages} locale={locale} />
      }
    />
  );
}
