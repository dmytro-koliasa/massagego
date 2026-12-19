---
grilled: true
issue: 401
---

# Interface language survives footer links; sign-in tab titles are localized

## Problem

On client and masseur portal pages the footer links About, Privacy and Terms always open the
Ukrainian (unprefixed) pages, even when the interface is English. Ukrainian sign-in pages have
English browser tab titles.

## Current behaviour (read in code)

- `src/components/site-footer.tsx`: on portal paths the three links are hard-coded unprefixed;
  on public paths they follow the URL locale.
- Portal language comes from `localStorage` and the `serein-locale` cookie; the URL has no locale.
- `client/login`, `masseur/login`, `client` and `masseur` layouts export static English `metadata`.
  The notifications pages already build a localized title from the cookie.

## Requirements (from the issue)

- FR-1: From an English portal the footer opens `/en/about`, `/en/privacy`, `/en/terms`; from a
  Ukrainian portal the unprefixed pages.
- FR-2: On public pages the links follow the current URL. The routing scheme does not change.
- FR-3: Sign-in tab titles match the interface language, in a clean browser and on a repeat sign-in.
- FR-4: Tests cover the three links, language switching and back navigation on phone and desktop,
  checking URL, heading language and the opened document.

## Decisions

- D-1 (owner, 2026-12-19): localize tab titles on the sign-in pages and in the client and masseur
  cabinets. Admin stays as it is.
- D-2 (owner, 2026-12-19): switching language on a document page also changes the cabinet language
  (existing saved preference). Opening a public page saves its language too (existing behaviour,
  `language-provider-marketing.tsx`), so `/en` → sign in stays English. An earlier version of this
  decision said that opening a link changes nothing; that was wrong about the code, and the owner
  chose to keep the behaviour.
- D-3 (owner, 2026-12-19): on the sign-in pages and in the cabinets the tab title changes together
  with the page text when the language is switched, without a reload.

## Assumptions

- A-1: Footer links on every portal page (including admin and account-deleted, same component)
  follow the saved interface language.
- A-2: Titles: `Вхід для клієнта` / `Client sign in`, `Вхід для масажиста` / `Masseur sign in`,
  `Клієнт` / `Client`, `Масажист` / `Masseur`, each followed by `— MassageGo`. The texts live in
  the i18n dictionaries. Notification page titles stay as they are.
- A-3: A clean browser with no saved language gets Ukrainian.
- A-4: A new e2e spec (390 and 1280 px) covers the links, switching, back navigation and titles, and
  joins the smoke list.
- A-5: No change to routing, the database or dependencies.
