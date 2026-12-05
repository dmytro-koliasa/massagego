# Spec: public masseur profile page (#235)

Status: groomed with the owner on 2026-12-05; implementation needs a separate go-ahead. Follow-up: [#272](https://github.com/dmytro-koliasa/massagego/issues/272) (Ukrainian-default language URLs and cached or static profile pages).

## Goals

A masseur can switch on a public page, a business card at `/masseur/<slug>`, and share its link. Anyone, including a search engine, sees the masseur's name, photo, description, massage types, city and gallery. Nobody without an account can get the phone number or the address, in the page, the HTML source, the data sent to the browser or the search results. A visitor who wants to book signs in or registers and lands on the booking page of that masseur.

## Decisions (owner, 2026-12-05)

1. **Rollout.** The site stays local until the owner says it is ready for the public. There is no global switch. The gate is the masseur's own opt-in. A pre-release item in #176 makes the legal review cover public profiles.
2. **Opt-in.** A new block "Profile visibility" ("Видимість профілю") in the masseur dashboard, separate from "General information". It has a toggle "Public page" ("Публічна сторінка"), off by default, stored in a new field (`publicProfileEnabled`, default `false`, with a migration; existing masseurs stay off). When on, a row appears: a read-only field with the link on the left and a "Copy link" button on the right. When off, the public URL answers 404 immediately. The client-only link `/client/masseur/<slug>` is removed from "General information". The explanation next to the toggle says: strangers see the name, photo, description, massage types, city and gallery; the page can appear in Google, including image search; after switching off the page disappears at once, but copies in search engines can stay for a while and the image files stay reachable by their direct links.
3. **Who is shown.** Only when the toggle is on and `isMasseurListed` is true (complete profile, verified email, not blocked or deleted, at least one availability record). When the toggle is on but the profile is incomplete, the dashboard block lists what is missing and the URL answers 404.
4. **What is shown.** Photo, name, description, massage types, city and gallery (up to 3 photos). Phone and address are never selected from the database for this page. In their place are blurred, CSS-only placeholders with no text inside (`aria-hidden`, nothing to copy, nothing in the DOM or the response that a bot could read), with the visible text "Phone is available after sign-in" / "You will see the address after sign-in" ("Телефон доступний після входу", "Адресу ви побачите після входу"). Client photos are never shown.
5. **Availability.** No free time on the public page. A schematic blurred calendar placeholder (CSS only, no content, `aria-hidden`, minimal weight) with the text "You will see free time after sign-in" ("Вільний час ви побачите після входу").
6. **URL.** Public page: `/masseur/<slug>`. The cabinet stays as it is (`/masseur/login`, `/masseur/dashboard`, `/masseur/notifications`). The slugs `login`, `dashboard`, `notifications` are reserved in the slug generator. A unit test reads the folders under `src/app/(portal)/masseur/` and fails if the generator can produce the name of any static page, so a new page without a reservation breaks CI. Rule when adding a page under `/masseur`: SQL-check existing slugs and migrate any clash. The future Ukrainian URL `/uk/masseur/<slug>` belongs to #222 and #272.
7. **Booking button.** One button "Book" ("Записатися") for everyone, linking to `/client/masseur/<slug>`. The existing `next` flow sends a guest to sign-in or registration and returns them to that masseur; a signed-in client lands on booking. Under the button: "Sign-in is required to book" ("Для запису потрібен вхід"). The page is identical for every visitor and does not read the session.
8. **Search.** The page is indexable (no `noindex`), has a canonical URL, and is in the sitemap only when the toggle is on and the profile is listed. Title: "Olena Kovalenko — massage therapist, Kyiv | MassageGo" in Ukrainian: "Олена Коваленко — масажистка, Київ | MassageGo". The goal is that a search for the masseur's name finds this card. Search engines see the name, photo, description, massage types, city and gallery, never the phone or the address.
9. **Link preview.**
   - 9.1 Metadata is Ukrainian for everyone for now (link bots and Google send no locale cookie). The metadata builder takes the language as an explicit parameter, called with `"uk"`, and does not read the cookie. Fixed phrases live in the `en.ts` and `uk.ts` dictionaries. #272 will pass the language from the URL.
   - 9.2 Preview image: the masseur's photo; if there is none, a generated image in the style of the catalog placeholder: accent background and the initials in the centre. Generated with `ImageResponse` (`next/og`), 1200×630. The shared initials function moves to `src/lib` and is used by the catalog, the booking page, the site header and the preview. The initials use the site font: one Manrope Bold TTF subset (Latin and Cyrillic, SIL OFL, with its licence file) is committed to the repository and read once at module scope; the 500 KB `ImageResponse` limit applies. (Next's built-in font also draws Cyrillic, checked during implementation; the committed font is for matching the site, the bold weight and independence from Next internals.) Colours are constants (CSS variables do not work there) checked against `globals.css` by a test. The image never shows the phone or the address.
   - 9.3 Absolute URLs come from the existing `SITE_URL` (fallback `AUTH_URL`), as for the other public pages. Without an origin the metadata has relative canonical and no image. A pre-release item in #176: set `SITE_URL` on the final domain and check the preview in Telegram and the Facebook debugger. The origin is never taken from the `Host` header.
   - 9.4 Photos: the profile photo and the whole gallery are public when the toggle is on; image search may index them (allowed). After switching off, the files stay reachable by direct link and the text says so; storage is not changed. Deleting a photo or an account removes it from the page. Upload processing (content check, metadata stripped, AR-13) is unchanged.
10. **Documents and texts.** All of it is brought in line in the implementation PR, not before: `docs/architecture/210-international-seo-discovery.md` (B1 replaced by B3, with the note that nothing goes public before the #176 legal review), `docs/business/business-rules.md` (AR-9 and a new rule), `docs/business/decisions.md` (BR-004 wording "public phone" means "visible to signed-in clients"; XR-1 note; a new log row), `user-roles.md`, `data-model-changes.md`, `implementation-plan.md`, `211-structured-data-social.md`, `docs/ops/pre-release.md`, `docs/testing.md`, README if it describes access; the privacy and terms pages (`src/app/(marketing)/privacy/page.tsx`, `terms/page.tsx`, drafts marked as not reviewed by a lawyer); the home page line about browsing masseurs; the dashboard texts; and code comments that use "public" for "visible to signed-in clients" (for example in `masseur-booking-view.tsx`). At the start of implementation a search for "public", "публічн", "sign in", "вхід", "protected" over `src`, `docs` and the README is turned into a checklist in `tasks.md`, and repeated before merge.
11. **Tests and acceptance.** See below.

## Design

- Route `src/app/(portal)/masseur/[slug]/page.tsx` (static folders keep priority over the dynamic segment); check the Next.js docs in `node_modules/next/dist/docs/` before coding. Server Component. The only client code is the copy button in the dashboard.
- One data function, for example `getPublicMasseurProfile(slug)`, with an explicit `select` that has no phone, address, email or coordinates. It returns `null` for any non-visible case. The same rule is used by the sitemap.
- The page does not read cookies or the session itself and has no per-visitor content, so it can be cached later (#272). It stays dynamic in this feature because the root layout reads cookies (see `docs/architecture/209-static-rendering.md`). The body language follows the visitor's language like every other page; only the metadata is fixed to Ukrainian.
- The dashboard block lives next to the other masseur dashboard sections; the API for the toggle is decided in `plan.md` (the existing profile route or a small dedicated one) and accepts only the owner masseur.
- Preview image: `opengraph-image` route for the profile (photo is used directly in metadata when it exists).
- No new dependencies are expected.

## Non-goals

Static or cached rendering and language URLs (#272); a masseur-chosen subset of gallery photos; closed or signed file storage; showing free time publicly; phone or address in any form; structured data beyond what #211 already covers; a global kill switch.

## Tests

Unit:
1. Reserved slugs read from the `(portal)/masseur` folders; the generator never returns them.
2. Visibility rule: all four combinations of toggle and listed.
3. Initials function: Cyrillic ("Олена Коваленко" → "ОК"), Latin ("Olena Kovalenko" → "OK"), `Ї І Є Ґ`, apostrophe and hyphen, one word, extra spaces, empty name.
4. Metadata builder: Ukrainian title and description, `uk_UA`, canonical and image with and without an origin, a local `/uploads/...` photo becomes absolute, a Blob URL stays as is, no phone or address.
5. Preview image: PNG of the Open Graph size; initials such as "ОК", "ЇІ", "ЄҐ", "ДЖ" and "AB" all give different images (a missing glyph would draw identical boxes); rendering Cyrillic needs no network; the colour constants match `globals.css`.

Integration (database):
6. The public query returns `null` for toggle off, incomplete profile, blocked, deleted and unknown slug, and its result has no phone or address keys.
7. Gallery: up to 3 photos in order; a deleted photo or account disappears.
8. Sitemap lists the page only when toggle is on and the profile is listed.
9. Toggle API: default off (also for existing rows after the migration), only the owner masseur can change it, a client or another masseur is refused, bad input is rejected.

E2E:
10. Guest path: open the page, see name, description, photo and gallery, see the blurred placeholders and the "after sign-in" texts, press "Book", land on sign-in with `next`, sign in as a client, land on `/client/masseur/<slug>`.
11. The phone number and the address of the fixture masseur appear nowhere in the raw HTML or in the React data payload of the page.
12. Dashboard: with the toggle off the URL is 404; switching on shows the link field and the copy button (the clipboard receives the link); switching off gives 404 at once; an incomplete profile shows what is missing and the page is 404.
13. An administrator block removes the page at once.
14. The page has no `noindex`, has a canonical URL and Open Graph tags; `/masseur/dashboard` and `/masseur/notifications` keep their `noindex`. (`robots.txt` only disallows `/api/`, so portals rely on `noindex`; this does not change.)
15. The preview image route for a masseur without a photo and with a Cyrillic name returns a 1200×630 PNG.
16. The public page is added to the screen reader tree test (#243) in both languages with no known findings, and the placeholders are `aria-hidden`.

## Acceptance

- All tests above pass, and lint, typecheck and knip are green in CI.
- The migration is checked on an empty and a filled database; the default is off.
- The page is a Server Component; the client bundle grows only by the dashboard copy button.
- Light and dark theme and a narrow mobile width are checked (screenshots in the PR).
- The documents and texts of decision 10 are updated and the repeated search before merge finds no outdated claim (result shown in the PR description).
- #176 has the new items: `SITE_URL` and preview check, legal review of the profile texts, the toggle off by default for real masseurs. The real Telegram and Google previews cannot be tested locally and stay a manual pre-release check.
