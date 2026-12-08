"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { initialsFromName } from "@/lib/initials";
import Image from "next/image";
import Link from "next/link";
import { LocationIcon, PhoneIcon } from "@/components/contact-icons";
import { useLanguage } from "@/components/language-provider";
import { MasseurGallery } from "@/components/masseur-gallery";
import { DAY_END_HOUR, DAY_START_HOUR } from "@/lib/booking-constants";
import { cityDisplayName } from "@/lib/city";
import { mainContentProps } from "@/lib/main-content";
import { getMassageTypeLabel } from "@/lib/massage-types";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import { shouldSkipImageOptimization } from "@/lib/upload-url";
import { ProfessionLabels } from "@/components/profession-labels";
import { ServicePlaceLabels } from "@/components/service-place-labels";
import { yearsOfExperienceLabel } from "@/lib/years-of-experience";
import { NearestFreeTime } from "@/components/nearest-free-time";
import { ReviewSection } from "@/components/reviews/review-section";
import {
  EMPTY_REVIEW_LIST,
  type ReviewListDto,
} from "@/lib/reviews/types";

/** Matches `sm:gap-8` between photo and text. */
const PROFILE_PHOTO_GAP_PX = 32;
/** Keep enough room for the copy column on mid widths. */
const PROFILE_TEXT_MIN_PX = 280;
/** Photo never claims more than this share of the row. */
const PROFILE_PHOTO_MAX_SHARE = 0.45;

function ProfilePhoto({
  image,
  name,
  initials,
  size,
}: {
  image: string | null | undefined;
  name: string;
  initials: string;
  size: number | null;
}) {
  return (
    <div
      className="relative aspect-square w-full overflow-hidden rounded-[5px] border border-surface-border bg-accent-soft sm:w-auto sm:max-w-[min(45%,24rem)] sm:shrink-0"
      style={
        size != null && size > 0
          ? { width: size, height: size, maxWidth: "none" }
          : undefined
      }
    >
      {image ? (
        <Image
          src={image}
          alt={name}
          fill
          sizes="(max-width: 639px) 100vw, 40vw"
          className="object-cover"
          unoptimized={shouldSkipImageOptimization(image)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-3xl font-medium text-accent sm:text-5xl">
          {initials}
        </div>
      )}
    </div>
  );
}

/** Clock mark for years of experience — same stroke weight as profession / place icons. */
function ExperienceIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className="size-[1.125rem] shrink-0"
    >
      <circle cx="8" cy="8" r="5.4" stroke="currentColor" strokeWidth="1.2" />
      <path
        d="M8 5.2V8l2.1 1.4"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Thin accent rule between profile field groups (text column width). */
function ProfileSectionRule() {
  return (
    <div
      role="presentation"
      className="h-px w-full bg-[color-mix(in_srgb,var(--accent)_34%,transparent)]"
    />
  );
}

/** Child silhouette for “accepts children” — same stroke weight as nearby labels. */
function AcceptsChildrenIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className="size-[1.125rem] shrink-0"
    >
      <circle cx="8" cy="4.4" r="1.9" stroke="currentColor" strokeWidth="1.2" />
      <path
        d="M5.2 13.2V11a2.8 2.8 0 0 1 2.8-2.8h0A2.8 2.8 0 0 1 10.8 11v2.2"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M4.4 7.6c.6-.7 1.5-1.1 2.4-1.1M11.6 7.6c-.6-.7-1.5-1.1-2.4-1.1"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Blurred masks standing in for values a visitor may only see after signing
 * in. Each mask is CSS generated content (`before:content-[...]`), not text in
 * the DOM: it holds nothing real, cannot be selected or copied, and is not
 * read by search engines or screen readers. Tailwind needs the full class
 * names written out, so the masks are literal strings, not built at runtime.
 */
const MASK_BASE =
  "block h-[1.2rem] select-none text-base leading-[1.2rem] font-semibold tracking-wide text-foreground/60 blur-[3px]";

const PHONE_MASK = "before:content-['+380_(XXX)_XXX-XX-XX']";

const ADDRESS_MASK = {
  uk: "before:content-['вул._Хххххххххх,_12,_кв._34']",
  en: "before:content-['12_Xxxxxxxxxx_St,_Apt_34']",
} as const;

function BlurredMask({ mask }: { mask: string }) {
  return <span aria-hidden="true" data-placeholder="" className={`${MASK_BASE} ${mask}`} />;
}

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
}: {
  profile: PublicMasseurProfile;
  availability: { hasFreeTime: boolean; labels: { en: string; uk: string } };
  reviews?: ReviewListDto;
}) {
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
  const experience = yearsOfExperienceLabel(profile.yearsOfExperience, locale);
  const hasSpecialization = profile.professionLabels.length > 0;
  const hasLocation = profile.servicePlaces.length > 0;
  const hasOther = Boolean(experience || profile.acceptsChildren);
  const hasDescription = Boolean(description);
  const rowRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [photoSize, setPhotoSize] = useState<number | null>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const text = textRef.current;
    if (!row || !text) return;

    let measuring = false;
    const update = () => {
      if (measuring) return;
      if (!window.matchMedia("(min-width: 640px)").matches) {
        setPhotoSize(null);
        return;
      }
      const rowW = row.getBoundingClientRect().width;
      const maxPhoto = Math.max(
        0,
        Math.min(
          rowW - PROFILE_PHOTO_GAP_PX - PROFILE_TEXT_MIN_PX,
          rowW * PROFILE_PHOTO_MAX_SHARE,
        ),
      );
      const textWidth = Math.max(
        PROFILE_TEXT_MIN_PX,
        rowW - PROFILE_PHOTO_GAP_PX - maxPhoto,
      );
      measuring = true;
      const prevWidth = text.style.width;
      text.style.width = `${textWidth}px`;
      const textH = text.scrollHeight;
      text.style.width = prevWidth;
      measuring = false;
      setPhotoSize(Math.max(0, Math.round(Math.min(textH, maxPhoto))));
    };

    const ro = new ResizeObserver(update);
    ro.observe(row);
    ro.observe(text);
    update();
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <main {...mainContentProps} className="flex flex-1 flex-col bg-background py-10">
      <div className="mx-auto w-full max-w-6xl px-[15px]">
        <section
          aria-labelledby="public-masseur-name"
          className="rounded-2xl border border-surface-border bg-surface p-6 sm:p-8"
        >
          {/*
            Section padding = equal top/left/bottom inset around the photo.
            gap-8 = space between photo and copy. Photo size tracks text height.
          */}
          <div
            ref={rowRef}
            className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8"
          >
            <ProfilePhoto
              image={profile.image}
              name={name}
              initials={initials}
              size={photoSize}
            />

            <div ref={textRef} className="min-w-0 flex-1 space-y-3 text-left">
              <h1
                id="public-masseur-name"
                className="font-display text-4xl font-semibold tracking-[-0.03em] text-foreground"
              >
                {name}
              </h1>
              {city ? (
                <p className="text-[22px] font-semibold text-foreground">{city}</p>
              ) : null}

              <div className="space-y-1.5">
                <p className="text-[17px] font-semibold text-foreground">
                  {t.profileContacts}
                </p>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <LocationIcon className="size-5 shrink-0 text-muted" />
                      <BlurredMask mask={ADDRESS_MASK[locale]} />
                    </div>
                    <p className="text-sm text-muted">{t.publicProfileAddressLocked}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <PhoneIcon className="size-5 shrink-0 text-muted" />
                      <BlurredMask mask={PHONE_MASK} />
                    </div>
                    <p className="text-sm text-muted">{t.publicProfilePhoneLocked}</p>
                  </div>
                </div>
              </div>

              {hasSpecialization || hasLocation || hasOther || hasDescription ? (
                <ProfileSectionRule />
              ) : null}

              {hasSpecialization ? (
                <div className="space-y-1.5">
                  <p className="text-[17px] font-semibold text-foreground">
                    {t.profileSpecialization}
                  </p>
                  <ProfessionLabels labels={profile.professionLabels} emphasis />
                  <p className="text-sm text-muted">{t.professionStatedBySpecialist}</p>
                </div>
              ) : null}

              {hasSpecialization && (hasLocation || hasOther || hasDescription) ? (
                <ProfileSectionRule />
              ) : null}

              {hasLocation ? (
                <div className="space-y-1.5">
                  <p className="text-[17px] font-semibold text-foreground">
                    {t.profileLocation}
                  </p>
                  <ServicePlaceLabels places={profile.servicePlaces} emphasis />
                </div>
              ) : null}

              {hasLocation && (hasOther || hasDescription) ? (
                <ProfileSectionRule />
              ) : null}

              {hasOther ? (
                <div className="space-y-1.5">
                  <p className="text-[17px] font-semibold text-foreground">
                    {t.profileOther}
                  </p>
                  <div className="space-y-1">
                    {experience ? (
                      <p className="flex items-center gap-1.5 text-base font-semibold text-foreground">
                        <ExperienceIcon />
                        <span>{experience}</span>
                      </p>
                    ) : null}
                    {profile.acceptsChildren ? (
                      <p className="flex items-center gap-1.5 text-base font-semibold text-foreground">
                        <AcceptsChildrenIcon />
                        <span>{t.profileAcceptsChildren}</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {hasOther && hasDescription ? <ProfileSectionRule /> : null}

              {hasDescription ? (
                <div className="space-y-1.5">
                  <p className="text-[17px] font-semibold text-foreground">
                    {t.profileDescription}
                  </p>
                  <p className="max-w-2xl text-base leading-relaxed text-muted">
                    {description}
                  </p>
                </div>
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
                  className="rounded-full border border-transparent bg-gradient-to-br from-[color-mix(in_srgb,var(--accent)_72%,white)] to-[color-mix(in_srgb,var(--accent)_78%,black)] px-3.5 py-1.5 text-sm font-semibold text-white dark:from-[color-mix(in_srgb,var(--accent)_55%,#2a1840)] dark:to-[color-mix(in_srgb,var(--accent)_22%,#0c0814)] dark:text-white/95"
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

        <ReviewSection
          mode="public"
          masseurId=""
          slug={profile.slug}
          initial={reviews}
        />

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
            <BlurredCalendar locale={locale} />
          </div>
          <p className="mt-4 text-sm text-muted">{t.publicProfileCalendarLocked}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link
              href={`/client/masseur/${profile.slug}`}
              className="inline-flex h-12 items-center rounded-lg bg-accent px-6 text-sm font-medium text-accent-foreground transition hover:opacity-90"
            >
              {t.publicProfileBook}
            </Link>
            <NearestFreeTime
              hasFreeTime={availability.hasFreeTime}
              label={availability.labels[locale]}
            />
          </div>
          <p className="mt-2 text-sm text-muted">{t.publicProfileBookHint}</p>
        </section>
      </div>
    </main>
  );
}
