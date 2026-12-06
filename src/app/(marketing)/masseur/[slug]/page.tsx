import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicMasseurView } from "@/components/public-masseur-view";
import {
  getPublicMasseurProfile,
  getPublicNearestAvailability,
} from "@/lib/public-masseur-profile";
import { listVisibleMasseurReviews } from "@/lib/reviews/queries";
import { publicMasseurMetadata } from "@/lib/seo/masseur-metadata";

type PageProps = {
  params: Promise<{ slug: string }>;
};

/** One query for the page and its metadata. */
const getProfile = cache(getPublicMasseurProfile);

/**
 * Search engines and link bots send no language cookie, so the metadata is
 * Ukrainian for everyone for now; #272 passes the language of the URL.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getProfile(slug);
  return profile ? publicMasseurMetadata(profile, "uk") : {};
}

/**
 * Public business card of a masseur (#235): `/masseur/<slug>`.
 *
 * Same for every visitor: it reads no cookies or session itself, and the data
 * has no phone or address. The nearest free time is a minute-long server
 * cache of the next bookable instant (#281); the calendar stays hidden.
 * #272 can later cache the page itself. It lives in the marketing shell
 * (no session provider, no portal `noindex`). Static pages under
 * `(portal)/masseur` (login, dashboard, notifications) win over this dynamic
 * segment, and their names are reserved in `src/lib/reserved-slugs.ts`.
 */
export default async function PublicMasseurPage({ params }: PageProps) {
  const { slug } = await params;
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
    />
  );
}
