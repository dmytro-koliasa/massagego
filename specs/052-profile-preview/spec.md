---
grilled: true
issue: 384
---

# Preview the public profile before publishing

## Problem

A masseur cannot see how the public card looks before switching it on. The link is shown whenever
the switch is on and a slug exists, even when guests cannot open the page.

## Current behaviour (read in code)

- `/masseur/<slug>` exists only when the switch is on, a slug exists, the profile is complete
  (`masseurListingGaps` is empty) and the account is not blocked or deleted. It is a cached,
  indexable marketing page without cookies or session.
- `PublicMasseurView` renders the card from `PublicMasseurProfile`; the query never selects phone,
  address or email.
- `public-profile-section.tsx` shows missing fields and the link only while the switch is on; only
  the massage types gap is a link.
- `/masseur/<slug>/preview` already exists and is something else: the social link-preview image.

## Requirements (from the issue)

- FR-1: The owner opens a preview without publishing; it says whether it shows saved data or a draft.
- FR-2: Same view and visibility rules as the public card; no private contacts, addresses or client data.
- FR-3: Catalog and public page status are shown separately; missing fields link to editing.
- FR-4: The public link can be copied only when the page is really visible. The preview is private
  and not in the sitemap.
- FR-5: Incomplete and complete profile, switch off, switching off a published page.
- FR-6: Ukrainian and English, phone and desktop.

## Decisions

- D-1 (owner, 2026-12-20): the preview shows saved data only, labelled so. With unsaved form
  changes the dashboard warns to save first.
- D-2 (owner, 2026-12-20): a signed-in masseur page `/masseur/preview` with a "Preview" banner and
  a link back. It only ever shows the signed-in masseur's own card.
- D-3 (owner, 2026-12-20): the link and "Copy" appear only when the page is really visible. Catalog
  status and public page status are always shown separately, with the missing fields, also while
  the switch is off.

## Assumptions

- A-1: The preview reuses `PublicMasseurView` with the same fields as the public query (no phone,
  address, email or social URLs). It works for an incomplete profile: missing parts are just empty.
- A-2: In the preview the booking button and other actions do nothing. Reviews are the visible ones.
- A-3: The preview is `noindex`, behind the masseur sign-in, not in the sitemap. A blocked or
  deleted account has no access. No new public API.
- A-4: Every missing field links to its dashboard section.
- A-5: The preview button is always available. With unsaved changes a note next to it says the
  preview shows the saved version.
- A-6: The existing image route `/masseur/<slug>/preview` is not touched; `preview` is added to the
  reserved slugs.
- A-7: Tests: integration (own data only, no private fields), e2e on phone and desktop in both
  languages (incomplete, complete, switch off, switching off), added to the smoke list.
- A-8: No schema change and no new dependency.
