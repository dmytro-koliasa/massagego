import { notFound } from "next/navigation";
import { PublicMasseurView } from "@/components/public-masseur-view";
import { getPublicMasseurProfile } from "@/lib/public-masseur-profile";

type PageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * Public business card of a masseur (#235): `/masseur/<slug>`.
 *
 * Same for every visitor: it reads no cookies or session itself, and the data
 * has no phone or address. It lives in the marketing shell (no session
 * provider, no portal `noindex`). Static pages under `(portal)/masseur`
 * (login, dashboard, notifications) win over this dynamic segment, and their
 * names are reserved in `src/lib/reserved-slugs.ts`.
 */
export default async function PublicMasseurPage({ params }: PageProps) {
  const { slug } = await params;
  const profile = await getPublicMasseurProfile(slug);
  if (!profile) notFound();

  return <PublicMasseurView profile={profile} />;
}
