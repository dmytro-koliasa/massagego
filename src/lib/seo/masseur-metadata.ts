import type { Metadata } from "next";
import { cityDisplayName } from "@/lib/city";
import { dictionaries, type Locale } from "@/lib/i18n";
import {
  DEFAULT_LOCALE,
  hreflangLanguages,
  publicMasseurPath,
} from "@/lib/i18n/routing";
import type { PublicMasseurProfile } from "@/lib/public-masseur-profile";
import { SITE_NAME } from "@/lib/seo/public-metadata";
import {
  buildPublicSiteUrl,
  resolvePublicSiteOrigin,
  type SiteOriginEnv,
} from "@/lib/seo/site-origin";

export { publicMasseurPath };

/** Link previews use the card's own social size (see `initials-preview.tsx`). */
const PREVIEW = { width: 1200, height: 630 } as const;
const OPEN_GRAPH_LOCALES = { en: "en_US", uk: "uk_UA" } as const;
const DESCRIPTION_MAX = 160;

/** The name in the page language, else the other language, else a fallback. */
export function masseurDisplayName(
  profile: Pick<PublicMasseurProfile, "nameEn" | "nameUk">,
  locale: Locale,
) {
  const first = locale === "uk" ? profile.nameUk : profile.nameEn;
  const second = locale === "uk" ? profile.nameEn : profile.nameUk;
  return (
    first?.trim() ||
    second?.trim() ||
    dictionaries[locale].masseurFallbackName
  );
}

function clip(text: string) {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= DESCRIPTION_MAX) return flat;
  const cut = flat.slice(0, DESCRIPTION_MAX - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > 80 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function absolutizeLanguages(
  origin: string | null,
  languages: Record<string, string>,
): Record<string, string> {
  if (!origin) return languages;
  return Object.fromEntries(
    Object.entries(languages).map(([key, path]) => [
      key,
      buildPublicSiteUrl(origin, path),
    ]),
  );
}

/**
 * Metadata of the public masseur page (#235 / #272). Language comes from the
 * URL locale parameter, never from a cookie.
 *
 * Only public fields are used: nothing here can contain a phone or an address.
 */
export function publicMasseurMetadata(
  profile: PublicMasseurProfile,
  locale: Locale,
  env: SiteOriginEnv = process.env,
): Metadata {
  const t = dictionaries[locale];
  const name = masseurDisplayName(profile, locale);
  const city = cityDisplayName(profile, locale);
  const role = t.publicProfileRole;

  const title = `${name} — ${role}${city ? `, ${city}` : ""} | ${SITE_NAME}`;
  const text =
    (locale === "uk" ? profile.descriptionUk : profile.descriptionEn)?.trim() ||
    (locale === "uk" ? profile.descriptionEn : profile.descriptionUk)?.trim() ||
    "";
  const description = text
    ? clip(text)
    : t.publicProfileDescriptionFallback
        .replace("{name}", name)
        .replace("{role}", role)
        .replace("{city}", city || SITE_NAME);

  const path = publicMasseurPath(profile.slug, locale);
  const unprefixed = publicMasseurPath(profile.slug, DEFAULT_LOCALE);
  const origin = resolvePublicSiteOrigin(env);
  const canonical = origin.ok ? buildPublicSiteUrl(origin.origin, path) : path;
  const languages = absolutizeLanguages(
    origin.ok ? origin.origin : null,
    hreflangLanguages(unprefixed),
  );

  // Preview images must be absolute; without a configured origin, omit them.
  let images:
    | { url: string; width?: number; height?: number; alt: string }[]
    | undefined;
  if (origin.ok) {
    const photo = profile.image?.trim();
    images = photo
      ? [
          {
            // A local upload is a path on this site; a Blob URL is absolute.
            url: photo.startsWith("/")
              ? buildPublicSiteUrl(origin.origin, photo)
              : photo,
            alt: name,
          },
        ]
      : [
          {
            url: buildPublicSiteUrl(
              origin.origin,
              `${publicMasseurPath(profile.slug, DEFAULT_LOCALE)}/preview`,
            ),
            ...PREVIEW,
            alt: name,
          },
        ];
  }

  return {
    title,
    description,
    alternates: { canonical, languages },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      locale: OPEN_GRAPH_LOCALES[locale],
      ...(origin.ok ? { url: canonical } : {}),
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title,
      description,
      ...(images ? { images } : {}),
    },
    robots: { index: true, follow: true },
  };
}
