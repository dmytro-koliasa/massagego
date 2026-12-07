import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeHero } from "@/components/home-hero";
import { isLocale } from "@/lib/i18n/routing";
import { mainContentProps } from "@/lib/main-content";
import { publicPageMetadata } from "@/lib/seo/public-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!isLocale(raw)) return {};
  return publicPageMetadata("/", raw);
}

export default async function Home({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <main
      {...mainContentProps}
      className="relative -mt-[4.25rem] h-dvh overflow-hidden bg-[var(--landing-bg)]"
    >
      <HomeHero />
    </main>
  );
}
