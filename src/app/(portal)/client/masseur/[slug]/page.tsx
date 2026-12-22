import { DateTime } from "luxon";
import { cookies } from "next/headers";
import { resolveTimeZone } from "@/lib/masseur-time";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth/client";
import { PublicMasseurGallery } from "@/components/public-masseur-gallery";
import { MasseurBookingView } from "@/components/masseur-booking-view";
import { buildCatalogBackHref } from "@/lib/catalog-url";
import { isFavorite } from "@/lib/favorites";
import { hasFreeTimeOnDay } from "@/lib/free-time-subscriptions.server";
import { resolveRebookPreset } from "@/lib/rebook";
import { getClientBookableMasseur } from "@/lib/client-bookable-masseur";
import { nearestAvailabilityForMasseur } from "@/lib/masseur-catalog";
import { readLocaleCookie } from "@/lib/i18n/routing";
import { portalHomePath } from "@/lib/portals";
import { userHasPortal } from "@/lib/portals.server";
import { prisma } from "@/lib/prisma";
import { listMasseurReviews } from "@/lib/reviews/queries";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function MasseurBookingPage({
  params,
  searchParams,
}: PageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect(portalHomePath("client"));
  }

  const allowed = await userHasPortal(session.user.id, "client");
  if (!allowed) {
    redirect(portalHomePath("client"));
  }

  const { slug } = await params;
  const masseur = await getClientBookableMasseur(slug);
  if (!masseur) {
    notFound();
  }

  const query = await searchParams;
  const backHref = buildCatalogBackHref(query, masseur.id);

  if (masseur.slug !== slug) {
    const qs = new URLSearchParams(
      Object.entries(query).flatMap(([key, value]) =>
        typeof value === "string" ? [[key, value] as [string, string]] : [],
      ),
    ).toString();
    redirect(`/client/masseur/${masseur.slug}${qs ? `?${qs}` : ""}`);
  }

  const offersHomeVisit = masseur.servicePlaces.includes("home_visit");
  const [availability, homeVisitAvailability, clientUser, reviews, favorite] =
    await Promise.all([
      nearestAvailabilityForMasseur({
        id: masseur.id,
        timezone: masseur.timezone,
        bookingLeadHours: masseur.bookingLeadHours,
      }),
      offersHomeVisit
        ? nearestAvailabilityForMasseur(
            {
              id: masseur.id,
              timezone: masseur.timezone,
              bookingLeadHours: masseur.bookingLeadHours,
            },
            new Date(),
            masseur.homeVisitMinHours,
          )
        : Promise.resolve(null),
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
        timeZone: masseur.timezone,
        viewerId: session.user.id,
      }),
      isFavorite(session.user.id, masseur.id),
    ]);

  // Earlier choice from "Book again" (#382): only what is offered now.
  const preset = resolveRebookPreset(query, {
    massageTypes: masseur.massageTypes,
    servicePlaces: masseur.servicePlaces,
  });

  // Deep link from a free-time notice (#386): a valid day inside the booking window only.
  const weekParam = typeof query.week === "string" ? query.week : "";
  const week = /^\d{4}-\d{2}-\d{2}$/.test(weekParam)
    ? await resolveWeekParam(weekParam, masseur)
    : null;

  const cookieStore = await cookies();
  const locale = readLocaleCookie(cookieStore.get("serein-locale")?.value);

  return (
    <MasseurBookingView
      backHref={backHref}
      favorite={favorite}
      preset={preset}
      initialWeek={week?.day ?? null}
      weekTaken={week ? !week.free : false}
      masseur={{
        id: masseur.id,
        name: masseur.name,
        image: masseur.image,
        descriptionEn: masseur.descriptionEn,
        descriptionUk: masseur.descriptionUk,
        city: masseur.city,
        cityNameEn: masseur.cityNameEn,
        cityNameUk: masseur.cityNameUk,
        yearsOfExperience: masseur.yearsOfExperience,
        acceptsChildren: masseur.acceptsChildren,
        servicePlaces: masseur.servicePlaces,
        professionLabels: masseur.professionLabels,
        massageTypes: masseur.massageTypes,
        communicationLanguages: masseur.communicationLanguages,
        socialLinks: masseur.socialLinks,
        addresses: masseur.addresses,
        phone: masseur.phone,
        galleryImages: masseur.galleryImages,
        homeVisitMinHours: masseur.homeVisitMinHours,
        homeVisitTravelNoteEn: masseur.homeVisitTravelNoteEn,
        homeVisitTravelNoteUk: masseur.homeVisitTravelNoteUk,
      }}
      listed
      availability={availability}
      homeVisitAvailability={homeVisitAvailability}
      clientProfile={{
        name: clientUser?.name ?? null,
        phone: clientUser?.phone ?? null,
      }}
      reviews={reviews}
      canWrite={!clientUser?.blockedAt && !clientUser?.deletedAt}
      gallery={
        <PublicMasseurGallery images={masseur.galleryImages} locale={locale} />
      }
    />
  );
}

async function resolveWeekParam(
  day: string,
  masseur: { id: string; timezone: string; bookingLeadHours: number | null },
): Promise<{ day: string; free: boolean } | null> {
  const zone = resolveTimeZone(masseur.timezone);
  const today = DateTime.now().setZone(zone).startOf("day");
  const value = DateTime.fromISO(day, { zone });
  if (!value.isValid || value < today || value > today.plus({ days: 120 })) return null;
  const free = await hasFreeTimeOnDay({
    masseurId: masseur.id,
    timeZone: masseur.timezone,
    bookingLeadHours: masseur.bookingLeadHours,
    day,
  });
  return { day, free };
}
