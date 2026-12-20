"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { CommunicationLanguageList } from "@/components/communication-language-list";
import { MasseurInfo } from "@/components/masseur-info";
import { MasseurMassageTypes } from "@/components/masseur-massage-types";
import { DAY_END_HOUR, DAY_START_HOUR } from "@/lib/booking-constants";
import { mainContentProps } from "@/lib/main-content";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import { NearestFreeTime } from "@/components/nearest-free-time";
import { PublicReviewList } from "@/components/reviews/review-section";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { PublicSocialLinksSection } from "@/components/public-social-links-section";
import {
  EMPTY_REVIEW_LIST,
  type ReviewListDto,
} from "@/lib/reviews/types";

/** Schematic week chrome: CSS content only, no real schedule in the DOM. */
const WEEK_TITLE_MASK = {
  uk: "before:content-['Хх_Ххх_–_Хх_Ххх_20ХХ']",
  en: "before:content-['Xx_Xxx_–_Xx_Xxx_20XX']",
} as const;

const TODAY_MASK = {
  uk: "before:content-['Сьогодні']",
  en: "before:content-['Today']",
} as const;

const WEEKDAY_MASKS = {
  uk: [
    "before:content-['Пн']",
    "before:content-['Вт']",
    "before:content-['Ср']",
    "before:content-['Чт']",
    "before:content-['Пт']",
    "before:content-['Сб']",
    "before:content-['Нд']",
  ],
  en: [
    "before:content-['Mo']",
    "before:content-['Tu']",
    "before:content-['We']",
    "before:content-['Th']",
    "before:content-['Fr']",
    "before:content-['Sa']",
    "before:content-['Su']",
  ],
} as const;

const HOUR_COUNT = DAY_END_HOUR - DAY_START_HOUR;
/** Fake free slots: day index 0–6 × hour offset from DAY_START_HOUR (18 rows). */
const FREE_SLOTS = new Set([
  "1-3",
  "1-4",
  "1-12",
  "2-2",
  "2-5",
  "2-14",
  "3-6",
  "3-7",
  "3-15",
  "4-3",
  "4-8",
  "4-11",
  "5-4",
  "5-5",
  "5-16",
  "6-2",
  "6-9",
  "6-13",
]);

/**
 * Blurred stand-in for the client booking timegrid: week nav, 7 day columns,
 * and working-hour rows — same chrome shape, no real data. Book CTA stays clear.
 */
function BlurredCalendar({ locale }: { locale: "uk" | "en" }) {
  return (
    <div
      aria-hidden="true"
      data-placeholder=""
      className="select-none space-y-4 blur-[2.75px]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <span className="AvailabilityCalendarNavBtn pointer-events-none">
            ‹
          </span>
          <span className="AvailabilityCalendarNavBtn pointer-events-none">
            ›
          </span>
          <span
            className={`AvailabilityCalendarNavBtn AvailabilityCalendarNavBtnWide pointer-events-none ${TODAY_MASK[locale]}`}
          />
        </div>
        <div className="pt-1 text-right">
          <span
            className={`block text-base font-bold text-foreground/70 sm:text-lg ${WEEK_TITLE_MASK[locale]}`}
          />
          <span className="mt-0.5 block text-xs text-muted before:content-['UTC+02:00']" />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-surface-border">
        <div
          className="grid border-b border-surface-border bg-background/40"
          style={{ gridTemplateColumns: "2.75rem repeat(7, minmax(0, 1fr))" }}
        >
          <span className="border-r border-surface-border" />
          {WEEKDAY_MASKS[locale].map((mask, index) => (
            <span
              key={mask}
              className={`border-r border-surface-border px-1 py-2 text-center text-xs font-medium last:border-r-0 ${
                index >= 5 ? "text-foreground/70" : "text-foreground/45"
              } ${mask}`}
            />
          ))}
        </div>

        <div>
          {Array.from({ length: HOUR_COUNT }, (_, hourOffset) => {
            const hour = DAY_START_HOUR + hourOffset;
            const label = `${String(hour).padStart(2, "0")}:00`;
            return (
              <div
                key={hour}
                className="grid border-b border-surface-border/70 last:border-b-0"
                style={{
                  gridTemplateColumns: "2.75rem repeat(7, minmax(0, 1fr))",
                }}
              >
                <span className="flex h-[2.1rem] items-start justify-end border-r border-surface-border pr-1.5 pt-0.5 text-[0.65rem] text-foreground/40">
                  {label}
                </span>
                {Array.from({ length: 7 }, (_, day) => {
                  const free = FREE_SLOTS.has(`${day}-${hourOffset}`);
                  const weekend = day >= 5;
                  return (
                    <span
                      key={day}
                      className={`h-[2.1rem] border-r border-surface-border/60 last:border-r-0 ${
                        free
                          ? "bg-accent/35"
                          : weekend
                            ? "bg-foreground/[0.07]"
                            : "bg-transparent"
                      }`}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PublicMasseurView({
  profile,
  availability,
  reviews = EMPTY_REVIEW_LIST,
  gallery = null,
  preview = false,
}: {
  profile: PublicMasseurProfile;
  availability: { hasFreeTime: boolean; labels: { en: string; uk: string } };
  reviews?: ReviewListDto;
  /** Server-rendered public gallery (passed from the page as a Server Component). */
  gallery?: ReactNode;
  /** The owner's preview (#384): nothing here books, likes or reveals links. */
  preview?: boolean;
}) {
  const { t, locale } = useLanguage();

  return (
    <main {...mainContentProps} className="flex flex-1 flex-col bg-background py-10">
      <div className="mx-auto w-full max-w-page px-[15px]">
        <MasseurInfo profile={profile} />
        <CommunicationLanguageList asSection languages={profile.communicationLanguages} />

        <PublicSocialLinksSection
          slug={profile.slug}
          networks={profile.socialNetworks}
          preview={preview}
        />

        <MasseurMassageTypes types={profile.massageTypes} />

        {gallery}

        <SectionCard
          aria-labelledby="public-masseur-book"
          className="mt-8"
        >
          <SectionTitle id="public-masseur-book">
            {t.bookingSelectSlot}
          </SectionTitle>
          <div className="mt-4">
            <BlurredCalendar locale={locale} />
          </div>
          <p className="mt-4 text-sm text-muted">{t.publicProfileCalendarLocked}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            {preview ? (
              <span
                aria-disabled="true"
                className="inline-flex h-11 items-center rounded-lg bg-accent px-6 text-sm font-medium text-accent-foreground opacity-60"
              >
                {t.publicProfileBook}
              </span>
            ) : (
              <Link
                href={`/client/masseur/${profile.slug}`}
                className="inline-flex h-11 items-center rounded-lg bg-accent px-6 text-sm font-medium text-accent-foreground transition hover:opacity-90"
              >
                {t.publicProfileBook}
              </Link>
            )}
            <NearestFreeTime
              hasFreeTime={availability.hasFreeTime}
              label={availability.labels[locale]}
            />
          </div>
          <p className="mt-2 text-sm text-muted">{t.publicProfileBookHint}</p>
        </SectionCard>

        <PublicReviewList slug={profile.slug} initial={reviews} preview={preview} />
      </div>
    </main>
  );
}
