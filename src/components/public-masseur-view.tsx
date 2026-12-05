"use client";

import { initialsFromName } from "@/lib/initials";
import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { MasseurGallery } from "@/components/masseur-gallery";
import { cityDisplayName } from "@/lib/city";
import { mainContentProps } from "@/lib/main-content";
import { getMassageTypeLabel } from "@/lib/massage-types";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import { shouldSkipImageOptimization } from "@/lib/upload-url";

/**
 * A blurred bar standing in for a value the visitor may only see after
 * signing in. It is drawn with CSS only: there is no text, no number and no
 * element a script could read, so nothing real is ever sent to the browser.
 */
function BlurredBar({ width }: { width: string }) {
  return (
    <span
      aria-hidden="true"
      data-placeholder=""
      className={`inline-block h-4 rounded bg-foreground/25 blur-[3px] ${width}`}
    />
  );
}

/** A schematic week of free time: blurred empty cells, CSS only. */
function BlurredCalendar() {
  return (
    <div
      aria-hidden="true"
      data-placeholder=""
      className="grid grid-cols-7 gap-2 opacity-60 blur-[2px]"
    >
      {Array.from({ length: 28 }, (_, index) => (
        <span
          key={index}
          className={`h-7 rounded bg-foreground/20 ${index % 5 === 2 ? "bg-accent/40" : ""}`}
        />
      ))}
    </div>
  );
}

export function PublicMasseurView({ profile }: { profile: PublicMasseurProfile }) {
  const { t, locale } = useLanguage();

  const name =
    (locale === "uk" ? profile.nameUk : profile.nameEn)?.trim() ||
    (locale === "uk" ? profile.nameEn : profile.nameUk)?.trim() ||
    t.masseurFallbackName;
  const description =
    (locale === "uk" ? profile.descriptionUk : profile.descriptionEn)?.trim() ||
    "";
  const city = cityDisplayName(profile, locale);
  const initials = initialsFromName(name);

  return (
    <main {...mainContentProps} className="flex flex-1 flex-col bg-background py-10">
      <div className="mx-auto w-full max-w-6xl px-[15px]">
        <section
          aria-labelledby="public-masseur-name"
          className="rounded-2xl border border-surface-border bg-surface p-6 sm:p-8"
        >
          <div className="grid gap-8 sm:grid-cols-[200px_1fr]">
            <div className="relative mx-auto h-44 w-44 overflow-hidden rounded-[5px] border border-surface-border bg-accent-soft sm:mx-0">
              {profile.image ? (
                <Image
                  src={profile.image}
                  alt={name}
                  fill
                  sizes="176px"
                  className="object-cover"
                  unoptimized={shouldSkipImageOptimization(profile.image)}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-3xl font-medium text-accent">
                  {initials}
                </div>
              )}
            </div>

            <div className="space-y-3 text-left">
              <p className="text-sm uppercase tracking-[0.14em] text-muted">
                {t.bookingEyebrow}
              </p>
              <h1
                id="public-masseur-name"
                className="font-display text-4xl tracking-[-0.03em] text-foreground"
              >
                {name}
              </h1>
              {city ? <p className="text-[18px] text-muted">{city}</p> : null}

              <div className="space-y-1">
                <p className="flex items-center gap-3 text-sm text-muted">
                  <BlurredBar width="w-40" />
                  <span>{t.publicProfilePhoneLocked}</span>
                </p>
                <p className="flex items-center gap-3 text-sm text-muted">
                  <BlurredBar width="w-56" />
                  <span>{t.publicProfileAddressLocked}</span>
                </p>
              </div>

              {description ? (
                <p className="max-w-2xl text-base leading-relaxed text-muted">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {profile.massageTypes.length > 0 ? (
          <section
            aria-labelledby="public-masseur-types"
            className="mt-8 rounded-2xl border border-surface-border bg-surface p-6 sm:p-8"
          >
            <h2
              id="public-masseur-types"
              className="text-xl font-bold tracking-[-0.02em] text-foreground"
            >
              {t.publicProfileTypesTitle}
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {profile.massageTypes.map((type) => (
                <li
                  key={type}
                  className="rounded-full border border-surface-border bg-background/60 px-3 py-1 text-sm text-foreground"
                >
                  {getMassageTypeLabel(type, locale)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {profile.galleryImages.length > 0 ? (
          <MasseurGallery initialImages={profile.galleryImages} />
        ) : null}

        <section
          aria-labelledby="public-masseur-book"
          className="mt-8 rounded-2xl border border-surface-border bg-surface p-6 sm:p-8"
        >
          <h2
            id="public-masseur-book"
            className="text-xl font-bold tracking-[-0.02em] text-foreground"
          >
            {t.bookingSelectSlot}
          </h2>
          <div className="mt-4">
            <BlurredCalendar />
          </div>
          <p className="mt-4 text-sm text-muted">{t.publicProfileCalendarLocked}</p>
          <div className="mt-5">
            <Link
              href={`/client/masseur/${profile.slug}`}
              className="inline-flex h-12 items-center rounded-lg bg-accent px-6 text-sm font-medium text-accent-foreground transition hover:opacity-90"
            >
              {t.publicProfileBook}
            </Link>
            <p className="mt-2 text-sm text-muted">{t.publicProfileBookHint}</p>
          </div>
        </section>
      </div>
    </main>
  );
}
