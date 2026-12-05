# Tasks: public masseur profile page (#235)

Order follows [plan.md](plan.md). Tick a box only when its test passes. Implementation starts only after the owner approves this plan.

## Slices

- [x] 1. Reserved slugs and the folder-reading test
- [x] 2. `publicProfileEnabled`, migration, PATCH support, `masseurListingGaps`, `isPublicProfileVisible`, dashboard block (old link removed)
- [x] 3. `getPublicMasseurProfile`, public page, placeholders, "Book" button and caption
- [x] 4. `src/lib/initials.ts` shared by four places, Manrope Bold subset with licence, preview image route
- [x] 5. Metadata for the page, sitemap entries
- [x] 6. Screen reader and axe coverage of the public page
- [x] 7. Documents and texts below, repeated search (#176 items: in `docs/ops/pre-release.md`; the issue comment is posted with the PR)

## Sweep checklist (search done 2026-12-05; repeat before merge)

Search words: `public`, `публічн`, `publichn`, `visible to`, `бачать`, `sign in`, `вхід`, `protected`, `behind login`, `clients only`, over `src`, `docs`, `specs/lessons.md` and `README.md`. Mark each place "changed" or "kept, because ...".

### Documents
- [x] `docs/architecture/210-international-seo-discovery.md`: replace B1 by B3 in the decision table and the summary (lines about the recommendation and "Public discovery"); state that nothing goes public before #176.
- [x] `docs/architecture/211-structured-data-social.md`: check profile and preview statements.
- [x] `docs/architecture/209-static-rendering.md`: note that profile pages are dynamic for now and point to #272.
- [x] `docs/business/business-rules.md`: AR-9 (line 34) add the public card; line 252 "public `slug`" wording; add the rule for the public page, photos and consent.
- [x] `docs/business/decisions.md`: BR-004 and line 201 ("visible to any client" means signed-in clients), XR-1 list (line 48) and C-9 (line 640) check, line 672, new decision row dated 2026-12-05.
- [x] `docs/business/data-model-changes.md` (line 15 area): the new field and migration.
- [x] `docs/business/implementation-plan.md`: lines 29 (P-2 legal review now also covers public profiles) and 174 (phone notice).
- [x] `docs/business/user-roles.md`: guest permissions (public card), line 136 open items.
- [x] `docs/ops/pre-release.md`: line 52 area and the new #176 items (`SITE_URL`, preview check, lawyer review, toggle off for real masseurs).
- [x] `docs/testing.md`: the new unit, integration and E2E tests.
- [x] `README.md`: photos become public when a masseur turns the page on (line 9 area) if access is described.
- [x] `specs/013-public-masseur-profile/spec.md`: status line (kept; deviations recorded below).
- [x] A short rule in `docs/` (or `specs/lessons.md`): before adding a page under `/masseur`, SQL-check existing slugs and migrate any clash; the reserved-slug test covers the rest.

### Visible texts
- [x] `src/app/(marketing)/privacy/page.tsx` (EN and UK blocks): public page, photos, search engines, copies and direct file links after switching off. Draft, marked not reviewed by a lawyer.
- [x] `src/app/(marketing)/terms/page.tsx` (lines 49 and 98): "contact details marked public (including phone)" now needs: phone and address are shown only to signed-in clients; the public card shows name, photo, description, massage types, city and gallery.
- [x] `src/lib/i18n/en.ts` and `uk.ts`: `profilePhonePublicNotice` ("visible to clients" is still true but must say signed-in clients and not on the public page), `profileBookingLinkMissing` ("public booking link", lines 294 and 300), `profileBookingLink*` reused or replaced, all new keys symmetrical in both languages.
- [x] Home page copy about browsing masseurs (`en.ts` line 85 and its pair): kept, still true (the catalog needs sign-in).
- [x] Dashboard texts around the old link in `profile-general-section.tsx`.

### Code comments and names
- [x] `src/components/masseur-booking-view.tsx` lines 38 and 91: `publicPhone` and "Public phone (BR-004)" mean "visible to signed-in clients"; rename and reword.
- [x] `src/app/api/masseur/profile/route.ts` line 194 comment ("public phone").
- [x] `src/app/sitemap.ts` line 10 comment ("public marketing/legal URLs only").
- [x] `src/app/robots.ts` comments: kept, still true.
- [x] `src/app/(portal)/masseur/layout.tsx` (`portalRobots`): comment that the public page overrides it.

## Acceptance (from the spec)

- [ ] Tests 1–16 of the spec pass; lint, typecheck and knip green in CI.
- [ ] Migration checked on an empty and a filled database; default off.
- [ ] Page is a Server Component; client code only in the dashboard copy button.
- [ ] Light and dark theme and mobile width checked (screenshots in the PR).
- [ ] Sweep above finished and the repeated search shown in the PR description.
- [ ] #176 updated.

## Deviations from the plan (decided while implementing)

- The public page lives in `src/app/(marketing)/masseur/[slug]/page.tsx`, not under `(portal)`. The URL is the same. The marketing shell has no session provider and does not inherit the portal `noindex`, which is what a public page needs. Static pages under `(portal)/masseur` still win over the dynamic segment, and the reserved-slug test reads both folders.
- `page.tsx` is a Server Component with no cookie or session read; the visible text comes from a small client view (`PublicMasseurView`) because it needs the visitor's language, like every other view in the app. Only public fields reach it (checked by the HTML and RSC payload test).
- The public query decides completeness in the database with `listedMasseurWhere`, so phone and address values are never read. A test compares it with the pure `isPublicProfileVisible` rule.
- The switch has its own route `/api/masseur/public-profile` instead of extending `PATCH /api/masseur/profile`, which requires city, address and phone on every save.
- The preview image is a route handler (`/masseur/<slug>/preview`), not the `opengraph-image` file convention, because that convention overrides the metadata images and we want the photo when there is one. It answers 404 whenever the page itself would.
- Single-word names now show two letters everywhere (the site header already did); the other places showed one.
- Next's built-in `ImageResponse` font also draws Cyrillic (checked with a control test), so the committed Manrope Bold is for matching the site, not for avoiding empty boxes. The spec was corrected.
- The metadata title uses the neutral word "масажист" / "massage therapist": the account has no gender field, so the feminine form from the spec example cannot be chosen.
