# #210 — International SEO and Public Discovery Architecture

**Type:** product and architecture decision. No application behavior changed.  
**Status:** Decided by the owner on 2026-11-29 (see the last section).

## Current localization architecture

| Part | Implementation |
| --- | --- |
| Locales | `en`, `uk`; custom typed dictionaries in `src/lib/i18n` |
| Selection | `serein-locale` cookie and `localStorage`; default `en` |
| Server render | Root layout reads the cookie, sets `<html lang>` and the initial locale |
| Client | `LanguageProvider` hydrates from `localStorage`; switching does not change the URL |
| Metadata | `/`, `/privacy`, `/terms` localize title and description from the cookie |
| Canonical | One per path; origin from `SITE_URL`, then `AUTH_URL` |
| Sitemap | `/`, `/privacy`, `/terms` |
| Portals | `noindex`; catalog and masseur profiles require a client session |

## Why languages are not independently indexable

Both languages share one URL and the language depends on a cookie. A crawler that sends no cookie receives English. Ukrainian copy therefore has no URL that can be indexed, listed in the sitemap or referenced by `hreflang`.

## Workstream A — locale URLs

| Option | Indexable Ukrainian | Migration | Main risk |
| --- | --- | --- | --- |
| **A1. Cookie only (today)** | No | None | Ukrainian search traffic is not addressed |
| **A2. Prefix for public pages only:** `/` stays English, add `/uk`, `/uk/privacy`, `/uk/terms` | Yes, for 3 pages | Small–medium: routes, canonicals, `hreflang`, sitemap, language switcher on public pages | Two locale mechanisms (URL on public pages, cookie in portals) must stay consistent |
| **A3. Prefix everywhere:** `/en/...`, `/uk/...` | Yes | Large: all routes, proxy matcher, auth callbacks, `next` redirects, emails, Telegram links, E2E | Breaks existing links without redirects; high auth regression surface |
| **A4. Query parameter** `?lang=uk` | Possible | Small | Weaker URL signal, easy to canonicalize incorrectly |
| **A5. Subdomains or separate domains** | Yes | Medium–large | Depends on the undecided host (#173); cookie and auth scope |

Requirements for any of A2–A5: self-referencing canonical per language, reciprocal `hreflang` with `x-default`, both languages in the sitemap, `<html lang>` matching the URL, and no forced redirect based on the cookie (crawlers and shared links must get the requested language).

**Recommendation:** **A2**, implemented after the production origin is chosen (#173). It addresses the limitation for the only indexable pages without touching auth or portals.

## Workstream B — public discovery

| Option | What becomes public | SEO opportunity | Privacy and security impact |
| --- | --- | --- | --- |
| **B1. Keep protected (before #235)** | Nothing | Marketing and legal pages only | No change |
| **B2. Public city/service landing pages without personal data** | Aggregate or editorial content | Local queries | Low, if no per-person data; needs real content to avoid thin pages |
| **B3. Opt-in public profiles with limited fields** | Name, city, massage types, description, chosen photos | High | Personal data becomes public and cacheable by third parties; needs consent, withdrawal, removal from index, legal review (#176) |
| **B4. Full public catalog** | Current profile page including phone and address | Highest | Not advisable: BR-004 makes the phone visible to clients, not to anonymous visitors; scraping and harassment risk |

Existing rules that a public option would change: AR-9 / BR-010 (catalog visibility for clients), BR-004 (phone visibility), XR-1 (privacy review). Blocked, deleted and unlisted masseurs would also need to disappear from public pages and the index.

**Recommendation (2026-11):** B1, and B3 only after a product decision on consent and legal review (#176).

**Update 2026-12-05:** the owner chose **B3** in #235 (spec `specs/013-public-masseur-profile/spec.md`). Consent is the masseur's own switch, off by default; the card shows name, photo, description, massage types, city and gallery, never phone or address; blocked, deleted, unlisted or switched-off masseurs answer 404 and leave the sitemap at once. The catalog stays protected. Legal review (#176) remains a prerequisite for public launch, not for building it locally.

## Dependencies

- #173 (host and public origin): needed for final canonical and `hreflang` URLs.
- #176 (legal review): prerequisite for B3 or B4.
- #209: A2 would allow the public pages to be static per language.
- #211: with A1, structured data and social tags describe one URL per page.
- #191 (catalog scale) is separate and deferred.

## Decisions

| Topic | Decision |
| --- | --- |
| Locale URLs | **A2:** `/uk`, `/uk/privacy`, `/uk/terms`; English stays unprefixed; portals unchanged. Implement after the public origin is chosen (#173). |
| Public discovery | **B3 (2026-12-05, #235):** opt-in public masseur cards at `/masseur/<slug>`; the catalog and contact details stay protected. Was B1. |

Implementation of A2 is a separate issue.
