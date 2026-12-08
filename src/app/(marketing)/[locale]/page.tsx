import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { preload } from "react-dom";
import { HomeLanding } from "@/components/home-landing";
import { homeLandingCopy } from "@/lib/home-landing-copy";
import { HOME_HERO_IMAGE } from "@/lib/home-media";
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

  preload(HOME_HERO_IMAGE, { as: "image", type: "image/avif" });

  return (
    <main
      {...mainContentProps}
      className="relative -mt-[calc(30px+2.75rem)] h-dvh overflow-hidden bg-[var(--landing-bg)] min-[761px]:-mt-[4.25rem]"
    >
      <HomeLanding copy={homeLandingCopy(locale)} />
    </main>
  );
}
