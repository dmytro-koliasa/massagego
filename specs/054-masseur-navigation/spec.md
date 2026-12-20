---
grilled: true
issue: 390
---

# Masseur cabinet navigation

## Problem

To see the working day or change free hours, a masseur scrolls past a long profile form. The
calendar, bulk cancel and recent cancellations are near the bottom of `/masseur/dashboard`.

## Current behaviour (read in code)

- One client component (`masseur-dashboard.tsx`) holds the whole page: Today, profile form,
  gallery, public profile, reviews, address, booking rules, calendar, time off, bulk cancel, recent
  cancellations, complaints, account access, account deletion.
- One sticky "Save profile" button saves the form and the unsaved calendar hours in one request.
  Drafts are kept in component state and `localStorage`.
- Existing links: `?slot=<ISO>` (Today, recent cancellations, notifications), `#reviews`
  (review notification), `#bulk-cancel` (account deletion), and the "what blocks the catalog"
  anchors (`#profile-address`, `#profile-services`, `#massage-types`, `#profile-phone`,
  `#email-verification`, `#masseur-availability`).

## Requirements (from the issue)

- FR-1: "Today", "Schedule" and "Profile" navigation on the first screen; existing links keep working.
- FR-2: A normal sign-in shows the day; from it a masseur can open a session or the right week.
- FR-3: "Schedule" holds the calendar, bulk cancel and recent cancellations; summary and calendar
  stay consistent after changes.
- FR-4: Deep links open the right section and focus the target, including a cancelled booking.
- FR-5: "Profile" shows what blocks the catalog, publication state and the client's view.
- FR-6: Switching sections keeps form and calendar drafts (also across two weeks); it is visible what
  is unsaved and what was saved after a partial error.
- FR-7: The save button stays reachable; on a small screen it covers neither the last fields nor the
  footer (#365).
- FR-8: Ukrainian and English, phone and desktop.

## Decisions

- D-1: Three tabs on the same `/masseur/dashboard` page. Inactive sections are hidden, not
  unmounted, so drafts and the save button work as now. The active section is kept in the address.
  Routing does not change.
- D-2: "Today" holds the day block. "Schedule" holds the calendar, time off, bulk cancel and recent
  cancellations. "Profile" holds publication state and preview (first), the form, social links,
  services, gallery, address, booking rules, reviews, complaints, account access and account
  deletion. Heading, notifications link and banners (email, draft, save errors) show on every tab.
- D-3: One save button, renamed to "Save changes". The save bar is always shown on "Schedule" and
  "Profile", and on "Today" only when something is unsaved. A tab with unsaved changes carries a dot
  with screen-reader text. After a partial failure the dot stays only where something was not saved.

## Assumptions

- A-1: No API, database, routing or dependency change.
- A-2: "Today" is the default. The address is `?tab=schedule` or `?tab=profile`; switching adds a
  history entry, so the browser Back button returns to the previous tab.
- A-3: Existing links need no change: `?slot=` opens "Schedule"; `#reviews` and the catalog-gap
  anchors open "Profile"; `#bulk-cancel` and `#masseur-availability` open "Schedule". The target is
  scrolled into view and focused. A link to a cancelled booking's hour opens its week, as now.
- A-4: If saving is refused because of a form field, "Profile" opens; if because of an hour,
  "Schedule" opens.
- A-5: Tabs follow the ARIA tabs pattern (arrow keys, Home, End) and fit 320px without horizontal
  scroll. They stay at the top of the content and are not sticky.
- A-6: The footer stays reachable and the save bar covers neither the last fields nor the footer
  (#365).
- A-7: Tests: unit for address-to-tab mapping; e2e on phone and desktop in both languages (tabs,
  deep links, drafts of two weeks across tab switches, partial failure), added to smoke. Existing
  masseur e2e specs are updated to open the right tab. The six specs already failing outside smoke
  (#436) are not fixed here.
- A-8: The client cabinet (#389) may reuse the same tab pattern; it is not designed here.

## Non-goals

- Splitting data loading per tab.
- Redesigning the blocks themselves.
