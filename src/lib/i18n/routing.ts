import type { Locale } from "@/lib/i18n/types";
import { RESERVED_SLUGS } from "@/lib/reserved-slugs";

/** Default language: unprefixed public URLs (#272). */
export const DEFAULT_LOCALE: Locale = "uk";

/** Locales that appear as a first URL segment (`/en/...`). */
export const PREFIXED_LOCALES = ["en"] as const satisfies readonly Locale[];

export type PrefixedLocale = (typeof PREFIXED_LOCALES)[number];

const PREFIXED_SET = new Set<string>(PREFIXED_LOCALES);

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "uk" || value === "en";
}

export function isPrefixedLocale(
  value: string | null | undefined,
): value is PrefixedLocale {
  return value != null && PREFIXED_SET.has(value);
}

/** Cookie / storage fallback when nothing is stored (#272 decision 4). */
export function readLocaleCookie(value: string | undefined): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/**
 * Marketing paths that may appear without a locale prefix (Ukrainian) or under
 * `/en/...`. Portal and API paths are not included.
 */
export const MARKETING_STATIC_PATHS = [
	"/",
	"/about",
	"/privacy",
	"/terms",
] as const;

export type MarketingStaticPath = (typeof MARKETING_STATIC_PATHS)[number];

export function publicMasseurPath(slug: string, locale: Locale = DEFAULT_LOCALE) {
  const base = `/masseur/${slug}`;
  return locale === DEFAULT_LOCALE ? base : `/${locale}${base}`;
}

/**
 * Build the public URL for a marketing path in the given locale.
 * `path` is always the unprefixed form (`/`, `/privacy`, `/masseur/x`).
 */
export function localizeMarketingPath(path: string, locale: Locale): string {
  const normalized =
    path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path || "/";
  if (locale === DEFAULT_LOCALE) {
    return normalized === "" ? "/" : normalized;
  }
  if (normalized === "/") return `/${locale}`;
  return `/${locale}${normalized}`;
}

/** Paired URL for the language switcher (same page, other locale). */
export function pairedMarketingPath(pathname: string, next: Locale): string {
  return localizeMarketingPath(stripLocalePrefix(pathname), next);
}

export function stripLocalePrefix(pathname: string): string {
  if (pathname === "/en") return "/";
  if (pathname.startsWith("/en/")) {
    const rest = pathname.slice(3);
    return rest.startsWith("/") ? rest : `/${rest}`;
  }
  return pathname || "/";
}

/** Locale implied by the browser pathname (after middleware; no `/uk` in the bar). */
export function localeFromPathname(pathname: string): Locale {
  if (pathname === "/en" || pathname.startsWith("/en/")) return "en";
  return DEFAULT_LOCALE;
}

/**
 * Whether this request path is a portal / API / asset path that must not be
 * rewritten into `/uk/...`.
 */
export function isNonMarketingPath(pathname: string): boolean {
  if (
    pathname.startsWith("/api/") ||
    pathname === "/api" ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/media/") ||
    pathname.startsWith("/uploads/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/manifest.json"
  ) {
    return true;
  }

  if (
    pathname === "/client" ||
    pathname.startsWith("/client/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  ) {
    return true;
  }

  if (pathname === "/account-deleted" || pathname.startsWith("/account-deleted/")) {
    return true;
  }

  // Masseur portal: `/masseur` and reserved segments only. Public cards stay marketing.
  if (isMasseurPortalPath(pathname)) return true;

  // Prefixed portal would be wrong; `/en/client` is not a product URL — leave as 404 via app.
  return false;
}

/**
 * Masseur portal chrome only (login/dashboard/…), not public `/masseur/[slug]` cards (#306).
 */
export function isMasseurPortalPath(pathname: string): boolean {
  const path = stripLocalePrefix(pathname);
  if (path === "/masseur" || path === "/masseur/") return true;
  if (!path.startsWith("/masseur/")) return false;
  const segment = path.slice("/masseur/".length).split("/")[0] ?? "";
  return RESERVED_SLUGS.includes(segment);
}

/** Internal app path used after rewrite (`/uk/...` or `/en/...`). */
export function internalLocalePath(pathname: string, locale: Locale): string {
  const base = pathname === "/" ? "" : pathname;
  return `/${locale}${base}`;
}

export function hreflangLanguages(
  unprefixedPath: string,
): Record<string, string> {
  return {
    uk: localizeMarketingPath(unprefixedPath, "uk"),
    en: localizeMarketingPath(unprefixedPath, "en"),
    "x-default": localizeMarketingPath(unprefixedPath, DEFAULT_LOCALE),
  };
}
