"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { LocationIcon, PhoneIcon } from "@/components/contact-icons";
import { useLanguage } from "@/components/language-provider";
import { ProfessionLabels } from "@/components/profession-labels";
import { ServicePlaceLabels } from "@/components/service-place-labels";
import { cityDisplayName } from "@/lib/city";
import { initialsFromName } from "@/lib/initials";
import type { ProfessionLabelId } from "@/lib/profession-labels";
import type { ServicePlaceId } from "@/lib/service-places";
import { shouldSkipImageOptimization } from "@/lib/upload-url";
import { yearsOfExperienceLabel } from "@/lib/years-of-experience";

/** Shared masseur card fields for public and signed-in client pages. */
export type MasseurInfoProfile = {
  nameEn: string | null;
  nameUk: string | null;
  image: string | null;
  descriptionEn: string | null;
  descriptionUk: string | null;
  city: string | null;
  cityNameEn?: string | null;
  cityNameUk?: string | null;
  yearsOfExperience?: number | null;
  acceptsChildren?: boolean;
  servicePlaces: readonly ServicePlaceId[];
  professionLabels: readonly ProfessionLabelId[];
  /** Real street lines — only when contacts are revealed to a signed-in client. */
  addresses?: readonly string[];
  /** Real phone — only when contacts are revealed to a signed-in client. */
  phone?: string | null;
};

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

/**
 * Masseur identity card (photo + grouped profile fields).
 * `contacts="locked"` = public blurred placeholders; `"revealed"` = real address/phone.
 */
export function MasseurInfo({
  profile,
  contacts = "locked",
  className = "",
}: {
  profile: MasseurInfoProfile;
  contacts?: "locked" | "revealed";
  className?: string;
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
  const experience = yearsOfExperienceLabel(
    profile.yearsOfExperience ?? null,
    locale,
  );
  const acceptsChildren = Boolean(profile.acceptsChildren);
  const addressLines = (profile.addresses ?? [])
    .map((line) => line.trim())
    .filter(Boolean);
  const phone = profile.phone?.trim() || "";
  const hasSpecialization = profile.professionLabels.length > 0;
  const hasLocation = profile.servicePlaces.length > 0;
  const hasOther = Boolean(experience || acceptsChildren);
  const hasDescription = Boolean(description);
  const showContacts =
    contacts === "locked" || addressLines.length > 0 || Boolean(phone);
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
    <section
      aria-labelledby="masseur-info-name"
      className={`rounded-2xl border border-surface-border bg-surface p-6 sm:p-8${className ? ` ${className}` : ""}`}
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
            id="masseur-info-name"
            className="font-display text-4xl font-semibold tracking-[-0.03em] text-foreground"
          >
            {name}
          </h1>
          {city ? (
            <p className="text-[22px] font-semibold text-foreground">{city}</p>
          ) : null}

          {showContacts ? (
            <div className="space-y-1.5">
              <p className="text-[17px] font-semibold text-foreground">
                {t.profileContacts}
              </p>
              <div className="space-y-3">
                {contacts === "locked" ? (
                  <>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <LocationIcon className="size-5 shrink-0 text-muted" />
                        <BlurredMask mask={ADDRESS_MASK[locale]} />
                      </div>
                      <p className="text-sm text-muted">
                        {t.publicProfileAddressLocked}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <PhoneIcon className="size-5 shrink-0 text-muted" />
                        <BlurredMask mask={PHONE_MASK} />
                      </div>
                      <p className="text-sm text-muted">
                        {t.publicProfilePhoneLocked}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    {addressLines.length > 0 ? (
                      <div className="flex items-start gap-2">
                        <LocationIcon className="mt-0.5 size-5 shrink-0 text-muted" />
                        <div className="text-base font-semibold text-foreground">
                          {addressLines.map((line) => (
                            <p key={line}>{line}</p>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {phone ? (
                      <div className="flex items-center gap-2">
                        <PhoneIcon className="size-5 shrink-0 text-muted" />
                        <p className="text-base font-semibold text-foreground">
                          <span className="sr-only">{t.profilePhone}: </span>
                          {phone}
                        </p>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          ) : null}

          {showContacts &&
          (hasSpecialization || hasLocation || hasOther || hasDescription) ? (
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
                {acceptsChildren ? (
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
  );
}
