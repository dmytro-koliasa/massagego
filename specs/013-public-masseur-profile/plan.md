# Plan: public masseur profile page (#235)

Implements [spec.md](spec.md). Read the relevant guides in `node_modules/next/dist/docs/` (dynamic routes, metadata, `ImageResponse`, sitemap) before each slice that uses them. Each slice is its own commit with its tests; all slices go into one implementation PR (the documents and texts are cleaned in the same PR, spec decision 10).

## What exists today

- `src/lib/slug.ts`: `slugifyName`, `buildSlugBase`, `allocateUniqueSlug`; slugs are assigned once and stay stable. A masseur without a name has no slug.
- `src/lib/masseur-catalog.ts`: `isMasseurListed`.
- `src/app/(portal)/client/masseur/[slug]/page.tsx`: the signed-in booking page; it also accepts legacy cuid ids. It selects phone and address, so it must not be reused for the public page.
- `src/app/(portal)/masseur/{login,dashboard,notifications}` and `layout.tsx`, `page.tsx`; the portal layout sets `portalRobots` (`noindex`). The public page needs its own metadata that overrides it.
- `src/app/api/masseur/profile/route.ts` (GET, PATCH, POST photo, DELETE photo) with `masseurProfileSchema`, rate limits and `requireMasseurSession`.
- `src/components/masseur-dashboard/profile-general-section.tsx`: the link to `/client/masseur/<slug>` with a copy button (to be moved).
- `src/app/sitemap.ts` (static list, `force-dynamic`), `src/app/robots.ts` (disallows only `/api/`).
- `src/lib/seo/public-metadata.ts`, `src/lib/seo/site-origin.ts`.
- Catalog avatar initials are copied in `client-masseurs-view.tsx`, `masseur-booking-view.tsx` and `site-header.tsx`.

## Slices, in order

### 1. Reserved slugs (small, independent)
- Reserve `login`, `dashboard`, `notifications` in the slug generator (`allocateUniqueSlug` skips them, `-2` suffix as for any clash).
- Unit test: read the folder names under `src/app/(portal)/masseur/` (ignoring route groups, `[param]` and files) and assert the generator never returns any of them.
- SQL check on the local database that no existing slug clashes (none expected); the rule for future pages goes into `docs/` in slice 7.

### 2. Flag, API and dashboard block
- Prisma: `publicProfileEnabled Boolean @default(false)` on `User`; migration; existing rows stay off.
- API: extend `PATCH /api/masseur/profile` with `publicProfileEnabled` (reuses ownership, rate limit and validation). Add it to `masseurProfileSchema` and the profile GET select. Decide in the PR whether a dedicated route is cleaner; the default is the existing route.
- `src/lib/masseur-catalog.ts`: add `masseurListingGaps(...)` returning what is missing (name, city, address, phone, verified email, availability) and make `isMasseurListed` use it, so the dashboard list and the rule cannot differ.
- Visibility rule in one function `isPublicProfileVisible({ publicProfileEnabled, slug, ...listing })` (enabled, has a slug, listed).
- Dashboard: new section "Profile visibility" next to the other sections: toggle, explanation text (EN and UK), link row with read-only field and copy button when on, list of gaps when the profile is incomplete. Remove the link from `profile-general-section.tsx`; move its copy handler and keys (`profileBookingLink*`) into the new section and reword them.
- Tests: spec 2 (unit), 9 (integration), the toggle part of 12 (E2E, completed in slice 3).

### 3. Public page
- `src/lib/public-masseur-profile.ts`: `getPublicMasseurProfile(slug)` with an explicit `select` (name per language, image, descriptions, massage types, city names, gallery). No phone, address, email, coordinates. Looks up by `slug` only (not by legacy id). Returns `null` unless `isPublicProfileVisible`.
- `src/app/(portal)/masseur/[slug]/page.tsx`: Server Component; `notFound()` on `null`; no cookies or session read in the page. Content as in spec decisions 4, 5 and 7: photo, name, description, massage types, city, gallery, blurred phone and address placeholders (CSS only, `aria-hidden`), blurred calendar placeholder, "Book" link to `/client/masseur/<slug>` and the caption.
- Placeholders use existing design tokens (`docs/design.md`); no new CSS variables without declaring them (the CSS variables test fails otherwise). Light and dark theme.
- New EN and UK keys in `en.ts` and `uk.ts`.
- Tests: spec 6, 7 (integration), 10, 11, 12, 13 (E2E). The raw HTML and RSC payload test (11) uses fixture values for phone and address that are easy to search for.

### 4. Initials function and preview image
- Move the initials logic to `src/lib/initials.ts`; use it in the catalog avatar, the booking page and the site header (keep the header's email fallback as an option). Unit test (spec 3).
- Subset Manrope Bold (Latin and Cyrillic, SIL OFL) to a TTF in the repository (for example `src/assets/fonts/`), with its licence file and a one-line note about how it was produced. Keep it well under the 500 KB `ImageResponse` limit.
- `opengraph-image` for the profile route using `ImageResponse` at 1200×630: accent background and initials, font read once at module scope. Colours as constants; a test compares them with `globals.css`.
- Tests: spec 5 (unit: distinct images for "ОК", "ЇІ", "ЄҐ", "OK"; font covers `Ї І Є Ґ`, apostrophe and hyphen), 15 (E2E).

### 5. Metadata and sitemap
- `generateMetadata` for the public page using a builder that takes the language as a parameter, called with `"uk"`; title "Name — masseuse/masseur, City | MassageGo", description from the profile text (Ukrainian first, then English), canonical, Open Graph and Twitter tags, the photo as image when there is one (absolute through `SITE_URL`), otherwise the generated image; `robots` index and follow, overriding the portal layout's `noindex`. Fixed phrases go in the dictionaries.
- `src/app/sitemap.ts`: add visible profiles (query shares the visibility rule); update the comment.
- Tests: spec 4 (unit), 8 (integration), 14 (E2E).

### 6. Accessibility
- Add the public page to `e2e/a11y-screen-reader-243.spec.ts` (both languages, `KNOWN` stays empty) and check the placeholders are `aria-hidden`; run the axe test on the page.

### 7. Documents, texts and #176
- Work through `tasks.md` (the sweep list), then repeat the search before merge.
- Add the new items to #176 (`SITE_URL` and preview check, lawyer review of the profile texts, toggle off for real masseurs).

## Risks and decisions left to implementation

- A masseur without a slug cannot have a page; the dashboard block says to save a name first (existing `profileBookingLinkMissing` idea).
- The toggle is checked on every request. Nothing is cached in this feature, so "404 at once" holds without extra work; #272 adds revalidation.
- `ImageResponse` and the font limit: if the subset is larger than expected, keep Bold only and fewer glyphs.
- The portal layout's `noindex` is inherited by routes under `(portal)/masseur`; the page's own `robots` must win. Test 14 guards it. If it does not, the route moves to a route group outside the portal layout (routing change: ask the owner first).
- The profile photo URL: a local `/uploads/...` path needs the origin; Blob URLs are already absolute.

## Out of scope

Everything under "Non-goals" in the spec, and caching or static rendering (#272).
