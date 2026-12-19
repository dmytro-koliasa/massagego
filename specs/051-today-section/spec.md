---
grilled: false
issue: 378
---

# "Today" section for the masseur

## Problem

For daily work a masseur has to scroll past the whole profile form to reach the calendar. The first
screen needs the next visit, today's sessions, free hours and recent changes.

## Current behaviour (read in code)

- `masseur-dashboard.tsx` is one long page: profile sections first, then the availability calendar,
  bulk cancel and recent cancellations.
- `?slot=<ISO>` on the dashboard focuses an hour in the weekly calendar
  (`masseur-slot-deep-link.tsx`).
- A session card exists at `/masseur/dashboard/sessions/[id]` (#375).
- A booking is one row per hour; `bookingGroupId` groups hours from one client request.

## Requirements (from the issue)

- FR-1: The day follows the masseur's time zone; date, zone, next visit and sessions in order.
- FR-2: Office session, home visit, manual (walk-in) booking and free time are distinguishable;
  consecutive hours read clearly.
- FR-3: A session opens its card and the matching hour of the weekly calendar. Recent cancellations
  and changes show after a refresh.
- FR-4: "No bookings" and "no published hours" are separate states, with a way to manage the schedule.
- FR-5: Start and end of day, cancellation, home visit, manual booking and day change are covered.
- FR-6: Ukrainian and English, phone and desktop.

## Decisions

- D-1 (owner, 2026-12-19): "Today" is a block at the top of the existing dashboard. No new route;
  cabinet sections stay for #390.
- D-2 (owner, 2026-12-19): "changes" are new client bookings and client cancellations made in the
  last 24 hours, for any future date, each with the time of the change. No read state, no schema
  change.
- D-3 (owner, 2026-12-19): past sessions of today stay, dimmed; past free hours are hidden.

## Assumptions

- A-1: The day is the calendar day in the masseur's saved time zone (not an unsaved form value).
- A-2: "Next visit" is the nearest future confirmed session on any day, shown with its date.
- A-3: Consecutive hours of one booking group are one entry; consecutive free hours are one range.
- A-4: Entry kinds: office session, home visit, manual booking (no client account; a manual home
  visit shows both marks), free time.
- A-5: A session opens its card; every entry can open its first hour in the weekly calendar.
- A-6: "No published hours" means today has neither published hours nor sessions; "no bookings"
  means hours exist without sessions. Both link to the calendar.
- A-7: New `GET /api/masseur/today`: masseur session, own data only, `no-store`. No phone, address,
  note or free cancellation text in the response; the session card has them. At most 10 changes.
- A-8: Data reloads on open, with a refresh button, when the tab becomes visible again, and after a
  schedule save or bulk cancel. The "Recent cancellations" block stays.
- A-9: Tests: unit (day boundaries, clock change, grouping), integration (access and content),
  e2e on phone and desktop in both languages, added to the smoke list.
- A-10: No schema change and no new dependency.
