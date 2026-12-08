"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { initialsFromName } from "@/lib/initials";
import Image from "next/image";
import Link from "next/link";
import { LocationIcon, PhoneIcon } from "@/components/contact-icons";
import { useLanguage } from "@/components/language-provider";
import { MasseurGallery } from "@/components/masseur-gallery";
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

/** A schematic week of free time: blurred empty cells, CSS only. */
const MONTH_MASK = {
  uk: "before:content-['Хххххххх_20ХХ']",
  en: "before:content-['Xxxxxxxx_20XX']",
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

/** The month starts on a Tuesday: one empty cell, 31 days, three empty cells. */
const CALENDAR_LEAD = 1;
const CALENDAR_DAYS = 31;
const CALENDAR_CELLS = 35;
/** Days drawn as free time, so the mask reads like a booking calendar. */
const FREE_DAYS = new Set([3, 4, 8, 10, 11, 15, 17, 18, 22, 24, 25, 29, 31]);

/**
 * A schematic month: a blurred title, weekday names and numbered days. Like
 * the other masks, every label is CSS generated content and the day numbers
 * come from a CSS counter, so the DOM holds no text and no real schedule.
 */
function BlurredCalendar({ locale }: { locale: "uk" | "en" }) {
  return (
    <div
      aria-hidden="true"
      data-placeholder=""
      className="select-none space-y-3 blur-[2px]"
    >
      <span
        className={`block text-base font-semibold text-foreground/60 ${MONTH_MASK[locale]}`}
      />
      <div className="grid grid-cols-7 gap-2 [counter-reset:day]">
        {WEEKDAY_MASKS[locale].map((mask, index) => (
          <span
            key={mask}
            className={`text-center text-sm font-medium ${
              index >= 5 ? "text-foreground/75" : "text-foreground/50"
            } ${mask}`}
          />
        ))}
        {Array.from({ length: CALENDAR_CELLS }, (_, index) => {
          const day = index - CALENDAR_LEAD + 1;
          if (day < 1 || day > CALENDAR_DAYS) {
            return <span key={index} className="h-12 rounded-lg bg-foreground/5" />;
          }
          const weekend = index % 7 >= 5;
          const free = FREE_DAYS.has(day);
          return (
            <span
              key={index}
              className={`flex h-12 items-start justify-end rounded-lg p-1.5 text-xs font-semibold [counter-increment:day] before:content-[counter(day)] ${
                free
                  ? "bg-accent/30 text-accent"
                  : weekend
                    ? "bg-foreground/25 text-foreground/70"
                    : "bg-foreground/10 text-foreground/50"
              }`}
            />
          );
        })}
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
                <p className="text-[20px] font-semibold text-foreground">{city}</p>
              ) : null}
              <ProfessionLabels labels={profile.professionLabels} emphasis />
              {profile.professionLabels.length > 0 ? (
                <p className="text-sm text-muted">{t.professionStatedBySpecialist}</p>
              ) : null}
              <ServicePlaceLabels places={profile.servicePlaces} emphasis />

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-base font-semibold text-foreground">
                    {t.profileAddress}
                  </p>
                  <div className="flex items-center gap-2">
                    <LocationIcon className="size-5 shrink-0 text-muted" />
                    <BlurredMask mask={ADDRESS_MASK[locale]} />
                  </div>
                  <p className="text-sm text-muted">{t.publicProfileAddressLocked}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-base font-semibold text-foreground">
                    {t.profilePhone}
                  </p>
                  <div className="flex items-center gap-2">
                    <PhoneIcon className="size-5 shrink-0 text-muted" />
                    <BlurredMask mask={PHONE_MASK} />
                  </div>
                  <p className="text-sm text-muted">{t.publicProfilePhoneLocked}</p>
                </div>
              </div>

              {experience ? (
                <p className="text-base font-semibold text-foreground">
                  {experience}
                </p>
              ) : null}
              {profile.acceptsChildren ? (
                <p className="text-base font-semibold text-foreground">
                  {t.profileAcceptsChildren}
                </p>
              ) : null}

              {description ? (
                <div className="space-y-1.5">
                  <p className="text-base font-semibold text-foreground">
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
