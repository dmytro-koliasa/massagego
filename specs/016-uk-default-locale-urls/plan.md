# Plan: Ukrainian-default language URLs and cached public masseur pages (#272)

Implements [spec.md](spec.md) decisions 1–18.

Read installed Next.js docs under `node_modules/next/dist/docs/` for App Router i18n routing, `generateStaticParams`, `revalidate`, `revalidatePath`, and multiple root layouts before changing `src/app`. Do **not** enable Cache Components. Prefer project i18n skill `massagego-i18n-best-practices` over inventing a second locale system.

## What exists today

- Custom dictionaries `src/lib/i18n` (`en` | `uk`). Cookie + `localStorage` key `serein-locale`; default effectively `"en"` in root layout / init script.
- Single root `src/app/layout.tsx` calls `cookies()` for locale and theme → everything under it is dynamic (#209).
- Marketing under `(marketing)`: `/`, `/privacy`, `/terms`, `/masseur/[slug]`. Portal under `(portal)` with `noindex`.
- Public masseur page is cache-ready in data terms (no session/phone/address) but not statically rendered; metadata forced to `"uk"` until URL locale exists.
- Sitemap/robots `force-dynamic`; masseur URLs from `listPublicMasseurPages()`.
- `LanguageSwitcher` only writes cookie/storage; URLs do not change.
- No `middleware.ts`. Architecture notes: `docs/architecture/209-static-rendering.md`, `docs/architecture/210-international-seo-discovery.md` (A2 was English-unprefixed + `/uk` — reversed by this issue).

## Slices

### 1. Locale URL primitives

- Central allow-list: default locale `uk` (unprefixed), prefixed locales (`en` only for now). Helpers: parse locale from pathname, build localized path, paired path for the switcher, `hreflang` alternate map with `x-default` → Ukrainian URL.
- Default empty storage → `uk` (layout/init/`readLocaleCookie` and equivalents).
- Middleware (or equivalent): `301` `/uk` and `/uk/...` → strip `/uk`; reject/404 unknown locale prefixes that would otherwise collide with app routes.

### 2. Split root layouts (marketing vs portal)

- Restructure `src/app` into two root layout trees (route groups) so marketing SSR does not call `cookies()` for locale/theme, while portal may.
- Share fonts/CSS/providers via shared modules; accept full document navigation between marketing and portal.
- Marketing: `<html lang>` from URL locale. Portal: cookie/hydrate as today with default `uk`.

### 3. Marketing routes per locale

- One implementation for home, privacy, terms, masseur card, wired so unprefixed = `uk` and `/en/...` = `en`.
- Pages and `generateMetadata` take locale from the URL only. Wire `publicPageMetadata` / `publicMasseurMetadata` with reciprocal `alternates.languages` (and canonical per language).
- Pass URL locale into `LanguageProvider` as `initialLocale`. Update marketing `LanguageSwitcher` to navigate + persist.

### 4. ISR for public masseur cards

- `generateStaticParams` for listed public slugs × `{uk, en}` (uk represented as unprefixed route params as implemented).
- `revalidate = 300`. `dynamicParams` enabled for new slugs after build.
- Call `revalidatePath` for **both** language URLs wherever public visibility or cache-relevant public fields change (toggle public page, profile/gallery updates, admin block, account deletion, etc.).
- Home / privacy / terms: static (or cacheable) per locale URL; no slug `generateStaticParams` pipeline.

### 5. Sitemap and close-out

- Sitemap emits both language URLs for fixed pages and for each public masseur slug. Keep origin resolution at request time.
- Close GitHub #222 as superseded by #272 when the owner confirms.
- Tests: locale defaults; URL → copy/metadata; switcher navigation targets; `/uk` 301; unknown prefix 404; sitemap bilingual; masseur metadata both languages; revalidate helper coverage at mutation boundaries where practical.

## Suggested order

1 → 2 → 3 → 4 → 5 (primitives before layout split; routes before ISR hooks; sitemap/tests last).

## Out of scope

Cache Components/PPR, portal URL prefixes, Accept-Language redirects, i18n library swap, #283.
