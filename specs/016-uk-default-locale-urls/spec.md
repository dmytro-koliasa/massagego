---
grilled: true
---

# Spec: Ukrainian-default language URLs and cached public masseur pages (#272)

Status: the owner grilled and accepted this spec on 2026-12-07. Issue #222 is superseded by this work and should be closed as duplicate/superseded after this spec lands. Plan next, then implementation on a dedicated branch / one PR (or a thin series if the owner asks to split).

## Goals

Public marketing pages use **Ukrainian as the default language in the URL** (no prefix). English lives under `/en/...`. Locale for those pages comes from the URL, not from the cookie. Public masseur profile pages are prerendered or ISR-cached per language so they load quickly, with immediate cache invalidation when a profile is hidden, blocked, edited in a cache-relevant way, or deleted. Portals stay unprefixed and keep cookie-based language preference. Both languages appear in the sitemap with reciprocal `hreflang` and `x-default` pointing at the Ukrainian URL.

## Decisions

1. **Routing model.** Use an App Router `[locale]`-style structure for marketing so one page implementation serves every language. Ukrainian has **no** URL prefix (`/`, `/privacy`, `/terms`, `/masseur/<slug>`). English uses the `/en` prefix (`/en`, `/en/privacy`, `/en/terms`, `/en/masseur/<slug>`). Adding a future language means a locale code + dictionary + allow-list entry, not a new copy of every page. Do **not** enable Cache Components / PPR for this issue.

2. **Which URLs get language variants.** All current marketing surfaces: home, privacy, terms, and public masseur cards. Portals (`/client`, `/masseur` dashboard/login/notifications, `/admin`, …) stay **without** locale prefixes. Portal UI remains translated via dictionaries + cookie / `LanguageProvider`; more languages can be added later without portal URL changes.

3. **Language switcher.** On marketing pages the switcher **navigates** to the paired URL (e.g. `/privacy` ↔ `/en/privacy`, `/masseur/x` ↔ `/en/masseur/x`) and updates the locale cookie / `localStorage` so portals stay in sync. In portals the switcher keeps today’s behaviour: cookie + `localStorage` only, no URL prefix change.

4. **Default locale.** When no locale is stored, default is **`uk`** everywhere: marketing fallbacks, portal hydrate fallback, and the prefs init script (today’s `"en"` default becomes `"uk"`).

5. **Legacy unprefixed English.** The site is not in production with shared English bookmarks. Do **not** invent 301s from old “English was unprefixed” URLs to `/en/...`. After this ships, unprefixed marketing URLs are Ukrainian.

6. **`hreflang` and `x-default`.** Each marketing page emits reciprocal alternates for `uk` and `en`. **`x-default` points at the Ukrainian (unprefixed) URL.**

7. **Sitemap.** One sitemap lists **both** language URLs for every public page (fixed marketing paths and every listed public masseur slug × locale). Masseur URLs continue to come from `listPublicMasseurPages()` (dynamic DB read); newly enabled public profiles appear on the next sitemap fetch. Keep request-time origin resolution (`force-dynamic` on sitemap/robots as today) so the host is not frozen at build time.

8. **Locale source on marketing.** For marketing SSR HTML, `generateMetadata`, `<html lang>`, canonicals, and Open Graph locale, the language comes **only from the URL**. The cookie must not choose marketing copy or metadata. The public masseur metadata helper already takes an explicit locale; call it with the URL locale (not hard-coded `"uk"`).

9. **Caching model (no Cache Components).** Public masseur cards use classic App Router static generation / ISR: `generateStaticParams` for known `slug × locale`, `dynamicParams` so profiles enabled after a build still work, time-based `revalidate = 300`, and **mandatory** `revalidatePath` (both language URLs) on every mutation that changes visibility or cache-relevant public content (enable/disable public page, profile/gallery edits that affect the card, admin block, account deletion, and equivalent paths). Do not leave a hidden/blocked/deleted card served from cache.

10. **`/uk/...` URLs.** Requests to `/uk` or `/uk/...` **301** to the same path without the `/uk` prefix (clean canonical). Unknown locale prefixes (e.g. `/de/...`) are **404** / `notFound`.

11. **Issue #222.** Close #222 as superseded by #272 (Ukrainian-default + `/en`, not English-default + `/uk`).

12. **Theme on marketing.** Marketing server HTML does not branch on the theme cookie. Theme stays client-driven (existing init script + `ThemeProvider`), accepting the same class of pre-hydration theme behaviour already partially present.

13. **Revalidate interval.** Safety net `revalidate = 300` seconds on public masseur card routes, plus on-demand `revalidatePath` as in decision 9. Nearest-availability’s existing short process cache (#281) may remain separate; it does not force a 60s page `revalidate`.

14. **`LanguageProvider` on marketing.** Marketing passes URL locale into `LanguageProvider` as `initialLocale`. Client islands keep using `useLanguage()`. The switcher navigates + persists cookie as in decision 3. Do not leave cookie-driven locale as the source of truth on marketing.

15. **No Accept-Language (or cookie) forced redirect.** Visiting `/` or other unprefixed marketing URLs does not bounce the user to `/en` based on browser language. Language change is explicit via the switcher (or by opening an `/en/...` link).

16. **Unknown locale segment.** Only allow-listed locale prefix(es) for non-default languages; today that is `en`. Anything else under a locale-prefix pattern is not found.

17. **Root layouts.** Use **separate root layouts** for marketing and portal route trees (App Router multiple roots via route groups). Marketing root does not read locale/theme cookies for SSR. Portal root may read cookies for locale/theme SSR. Navigating between marketing and portal is a **full document load**; that trade-off is accepted.

18. **ISR scope.** Full ISR machinery (`generateStaticParams`, `revalidate = 300`, mutation `revalidatePath`) applies to **public masseur cards** (`/masseur/<slug>` and `/en/masseur/<slug>`). Home, privacy, and terms are **static** (or equivalently cacheable without slug param generation)—correct per-URL locale, but without the masseur slug×locale param pipeline.

## Assumptions

- Production host / public origin (#173) may still be undecided; absolute SEO URLs keep using `SITE_URL` / `AUTH_URL` resolution at request time for sitemap/robots. Static HTML must not invent a hostname in source. If a missing origin omits absolute images/canonicals, behaviour stays consistent with today’s helpers.
- Phone and address are never selected on the public masseur page (#235).
- Reserved portal segment names continue to win over the public `/masseur/[slug]` card (`reserved-slugs`).
- Dictionary keys for fixed metadata phrases already live in `en.ts` / `uk.ts` where needed; new chrome strings (if any) are added to both locales.
- Tests cover: unprefixed marketing is Ukrainian; `/en/...` is English; `hreflang` + `x-default`; sitemap contains both languages; `/uk/...` 301; unknown prefix 404; metadata for a masseur card in both languages; public card cache invalidation path is exercised or clearly unit-tested at the helper boundary; default locale `uk` when storage is empty.
- Implementation needs a normal feature branch and PR; removing the `deferred` label on #272 is an owner/process step when work starts in earnest.

## Out of scope

- Cache Components, PPR, or other experimental Next.js cache flags
- Locale prefixes inside portals
- Auto-redirect by `Accept-Language`
- Changing the localization library away from `src/lib/i18n`
- Public catalog listing pages beyond the existing home / legal / masseur card set
- Reworking #283 home-visit booking
- Paid CDN or host-specific products beyond what the chosen free/approved host already provides
