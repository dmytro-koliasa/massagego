---
grilled: true
issue: 436
---

# Bring six masseur e2e specs back to green

## Problem

Six masseur e2e specs outside `e2e/smoke-specs.txt` fail locally (issue #436). CI runs only the
smoke list, so a real regression in these flows would go unnoticed.

## Cause of each failure (found by running each spec and reading the code)

| Spec | Cause | Kind |
|---|---|---|
| `booking-masseur-walk-in` | The booked-hour dialog is now the session card, which trusts the server clock (`serverNow`). `page.clock.setFixedTime` no longer makes the slot "past", and past sessions show no buttons instead of disabled ones. | Outdated test |
| `masseur-availability-add` | The dashboard saves hours with the profile in one `PATCH /api/masseur/profile` (body `changes`); the test waited for `POST /api/masseur/availability`. | Outdated test |
| `masseur-inbox-booking` | (a) Spec 037 removed the "client left a note" hint and `hasClientNote` is always false. (b) A notification row opens `/masseur/dashboard/sessions/<id>`, not the dashboard. (c) The session card shows the whole note, no "Show more". (d) The note paragraph overflowed a 390 px screen when the note has a long unbroken word. | (a)–(c) outdated test, (d) application bug |
| `masseur-delete-account` | (a) Pending notifications without a booking, left by other specs, block every account deletion (`notification_unresolved`); the client spec already clears them. (b) The "Cancel all future bookings" link goes to the Schedule tab, which opens the confirmation by itself. (c) After a query-only link click (`?tab=profile` to no query) the full-screen preloader never went away, because it was cleared only when the pathname changed. | (a), (b) outdated test, (c) application bug |
| `masseur-profession-labels` | The theme button sits in the burger drawer below `md`; the shared profile block (#306) shows the "not checked" note on the client page too. | Outdated test |
| `masseur-service-places` | Addresses are always editable inputs (no "Edit address" step) and the theme button sits in the burger drawer. | Outdated test |

## Changes

- Tests: the six specs follow the current screens (see table).
- `src/components/session-details-card.tsx`: the note paragraph breaks long words (`overflow-wrap: anywhere`).
- `src/components/navigation-preloader.tsx`: also clears the pending state when the query string changes (`useSearchParams` inside `Suspense`).

## Out of scope

- The global "orphan pending notification blocks every account deletion" rule in
  `account-deletion-io.ts` (a design decision of the deletion work; the e2e specs clear the rows).
- The now unused dictionary key `bookingClientNoteFlag`.

## Decisions

1. All six specs join `e2e/smoke-specs.txt` so CI reports them (about +25 s on CI with two workers). Each has its own fixture suite, so they run in parallel safely.
2. The two application bugs found (note overflow, stuck preloader) are fixed in this PR, each covered by the specs that found it; no separate issues.

## Assumptions

- A-1: No database, API, dependency or architecture change.
- A-2: Checks: tsc, lint, unit, build, the six specs, full smoke with CI settings (retry 1). One PR, `Closes #436`.
