import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicMasseurGallery } from "@/components/public-masseur-gallery";
import { PublicMasseurView } from "@/components/public-masseur-view";
import { isLocale } from "@/lib/i18n/routing";
import {
  getPublicMasseurProfile,
  getPublicNearestAvailability,
  listPublicMasseurPages,
} from "@/lib/public-masseur-profile";
import { listVisibleMasseurReviews } from "@/lib/reviews/queries";
import { publicMasseurMetadata } from "@/lib/seo/masseur-metadata";

type PageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

/** One query for the page and its metadata. */
const getProfile = cache(getPublicMasseurProfile);

/** ISR safety net (#272); mutations also call revalidatePath. */
export const revalidate = 300;

/** Profiles enabled after build still resolve. */
export const dynamicParams = true;

export async function generateStaticParams() {
  const pages = await listPublicMasseurPages();
  return pages.flatMap(({ slug }) => [
    { locale: "uk", slug },
    { locale: "en", slug },
  ]);
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) return {};
  const profile = await getProfile(slug);
  return profile ? publicMasseurMetadata(profile, raw) : {};
}

/**
 * Public business card of a masseur (#235 / #272): `/masseur/<slug>` (uk) and
 * `/en/masseur/<slug>` (en). Locale comes from the URL. No cookies/session;
 * phone and address are never selected. Portal static segments under `/masseur`
 * win over this dynamic slug (`reserved-slugs`).
 */
export default async function PublicMasseurPage({ params }: PageProps) {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();

  const [profile, availability, reviews] = await Promise.all([
    getProfile(slug),
    getPublicNearestAvailability(slug),
    listVisibleMasseurReviews(slug),
  ]);
  if (!profile || !availability) notFound();

  return (
    <PublicMasseurView
      profile={profile}
      availability={availability}
      reviews={reviews}
      gallery={
        <PublicMasseurGallery
          images={profile.galleryImages}
          locale={raw}
        />
      }
    />
  );
}
