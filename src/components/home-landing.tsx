import Link from "next/link";
import {
  HomeLandingMotion,
  HOME_HERO_PHOTO_ID,
} from "@/components/home-landing-motion";
import { Preloader } from "@/components/preloader";
import type { HomeLandingCopy } from "@/lib/home-landing-copy";
import {
  HOME_CLIENT_CARD_IMAGE,
  HOME_HERO_IMAGE,
  HOME_MASSEUR_CARD_IMAGE,
  HOME_MEDIA_PRELOADER_ID,
  homeMediaReadyScript,
} from "@/lib/home-media";

/**
 * Server-rendered home landing (#302 A1/B/D): copy + static WebP imgs in HTML.
 * Client island only for Ken Burns / scroll-lock; preloader dismiss is inline JS.
 */
export function HomeLanding({ copy }: { copy: HomeLandingCopy }) {
  return (
    <section className="relative h-full overflow-hidden bg-[var(--landing-bg)] text-[var(--landing-fg)]">
      <HomeLandingMotion />

      <div className="pointer-events-none absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- static WebP, skip image optimizer (#302 B4) */}
        <img
          id={HOME_HERO_PHOTO_ID}
          src={HOME_HERO_IMAGE}
          alt=""
          width={1600}
          height={1000}
          decoding="async"
          fetchPriority="high"
          aria-hidden
          className="hero-photo-still absolute inset-0 h-full w-full object-cover object-center"
          style={{ opacity: "var(--landing-photo-opacity)" }}
        />
        <div
          className="absolute inset-0"
          style={{ background: "var(--landing-overlay)" }}
        />
        <div className="animate-soft-pulse absolute -left-20 top-1/4 h-80 w-80 rounded-full bg-[var(--landing-glow)] blur-3xl" />
        <div
          className="animate-soft-pulse absolute -right-16 bottom-1/4 h-72 w-72 rounded-full bg-[var(--landing-glow)] blur-3xl"
          style={{ animationDelay: "1.2s" }}
        />
      </div>

      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col justify-center gap-10 px-[15px] pb-[calc(3.5rem+1.5rem)] pt-[calc(4.25rem+1.5rem)] sm:gap-12 sm:pb-[calc(4rem+2rem)] sm:pt-[calc(4.25rem+2rem)]">
        <div className="max-w-3xl space-y-5">
          <p
            className="animate-fade-up font-display text-[clamp(3rem,9vw,5.75rem)] font-semibold leading-[0.92] tracking-[-0.04em] text-[var(--landing-title)]"
            style={{ animationDelay: "80ms" }}
          >
            MassageGo
          </p>
          <h1
            className="animate-fade-up font-display text-[clamp(1.35rem,3.5vw,2.15rem)] font-medium leading-snug tracking-[-0.02em] text-[var(--landing-fg)]"
            style={{ animationDelay: "160ms" }}
          >
            {copy.headlineLine1}{" "}
            <span className="text-[var(--landing-accent)]">
              {copy.headlineLine2}
            </span>
          </h1>
          <p
            className="animate-fade-up max-w-lg text-base leading-relaxed text-[var(--landing-muted)] sm:text-lg"
            style={{ animationDelay: "240ms" }}
          >
            {copy.heroSupport}
          </p>
        </div>

        <div
          className="animate-fade-up grid gap-4 sm:grid-cols-2 sm:gap-5"
          style={{ animationDelay: "340ms" }}
          role="group"
          aria-label={copy.roleGroupLabel}
        >
          <PathCard
            href="/masseur/login"
            title={copy.masseurTitle}
            description={copy.masseurDescription}
            tag={copy.pathCardEnter}
            imageAlt={copy.heroAlt}
            imageSrc={HOME_MASSEUR_CARD_IMAGE}
          />
          <PathCard
            href="/client/login"
            title={copy.clientTitle}
            description={copy.clientDescription}
            tag={copy.pathCardEnter}
            imageAlt={copy.heroAlt}
            imageSrc={HOME_CLIENT_CARD_IMAGE}
          />
        </div>
      </div>

      {/*
        Inline script may set hidden/aria-busy before hydrate (D8). Suppress so that
        intentional DOM tweak does not trip a hydration mismatch (#302).
      */}
      <div
        id={HOME_MEDIA_PRELOADER_ID}
        className="fixed inset-x-0 bottom-0 top-[4.25rem] z-40 flex items-center justify-center bg-[color-mix(in_srgb,var(--landing-bg)_92%,transparent)] backdrop-blur-md"
        role="status"
        aria-live="polite"
        aria-busy="true"
        suppressHydrationWarning
      >
        <Preloader label={copy.authPleaseWait} />
      </div>

      <script dangerouslySetInnerHTML={{ __html: homeMediaReadyScript }} />
    </section>
  );
}

function PathCard({
  href,
  title,
  description,
  tag,
  imageAlt,
  imageSrc,
}: {
  href: string;
  title: string;
  description: string;
  tag: string;
  imageAlt: string;
  imageSrc: string;
}) {
  return (
    <Link
      href={href}
      className="landing-path-card group relative flex flex-col overflow-hidden rounded-md border border-[var(--landing-border)] bg-[var(--landing-card)] backdrop-blur-md transition duration-300 hover:-translate-y-0.5 hover:border-[var(--landing-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
    >
      <div className="relative h-40 w-full overflow-hidden sm:h-44">
        {/* eslint-disable-next-line @next/next/no-img-element -- static WebP cards (#302 B4) */}
        <img
          data-home-card
          src={imageSrc}
          alt={imageAlt}
          width={640}
          height={360}
          decoding="async"
          className="absolute inset-0 h-full w-full scale-105 object-cover object-center blur-[2.5px]"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: "var(--landing-image-fade)" }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-[var(--landing-card)]"
        />
      </div>

      <div className="flex flex-1 flex-col gap-3 px-4 py-4 sm:px-5 sm:py-5">
        <div className="space-y-2">
          <span className="block font-display text-lg font-semibold uppercase tracking-[0.06em] text-[var(--landing-title)] sm:text-xl">
            {title}
          </span>
          <span className="block text-[calc(0.875rem+2px)] leading-relaxed text-[var(--landing-muted)]">
            {description}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <span className="inline-flex h-9 items-center rounded-sm border border-[var(--landing-border)] px-[13px] text-[calc(0.65rem+1px)] font-semibold uppercase tracking-[0.14em] text-[var(--landing-accent)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--landing-accent)_12%,transparent),0_1px_6px_color-mix(in_srgb,var(--landing-accent)_22%,transparent)] transition duration-300 group-hover:border-[var(--landing-accent)] group-hover:bg-[var(--accent-soft)]">
            {tag}
          </span>
          <span
            aria-hidden
            className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-[var(--landing-border)] text-[var(--landing-accent)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--landing-accent)_12%,transparent),0_1px_6px_color-mix(in_srgb,var(--landing-accent)_22%,transparent)] transition duration-300 group-hover:translate-x-0.5 group-hover:border-[var(--landing-accent)] group-hover:bg-[var(--accent-soft)]"
          >
            ↗
          </span>
        </div>
      </div>
    </Link>
  );
}
