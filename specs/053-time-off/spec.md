---
grilled: true
issue: 383
---

# Time off and breaks

## Problem

A masseur can toggle single hours, repeat a week and bulk-cancel all future bookings. There is no
way to close a limited period (vacation, a break) and see beforehand which clients it affects.

## Current behaviour (read in code)

- An open hour is one `AvailabilitySlot` row; closing it deletes the row.
- "Repeat week" deletes and recreates slots of the coming weeks, keeping only booked hours, so an
  hour closed by hand is opened again.
- Bulk cancel (`masseur-bulk-cancel.ts`) cancels every future booking at once.

## Requirements (from the issue)

- FR-1: A date range or an interval within a day, in the masseur's time zone.
- FR-2: Before applying, affected free hours and existing bookings are shown. Nothing is cancelled
  automatically; conflicts need an explicit decision.
- FR-3: No new bookings during time off; nearest free time and the catalog respect it. Repeat week
  must not silently open excluded time.
- FR-4: Time off can be changed or removed without losing unrelated edits and without creating hours
  that did not exist.
- FR-5: Overlaps, day boundaries, clock changes, multi-hour home visits, applying twice.
- FR-6: Ukrainian and English, phone and desktop.

## Decisions

- D-1 (owner, 2026-12-20): a new table for time off (additive migration, approved for local and CI;
  production migration needs its own approval). Published hours are hidden while it is active, not
  deleted.
- D-2 (owner, 2026-12-20): time off cannot be applied while confirmed bookings that have not started
  overlap it. They are listed with links; the masseur cancels them first. The server enforces this.
- D-3 (owner, 2026-12-20): one-off periods only. Recurring breaks are a later task.

## Assumptions

- A-1: Table `TimeOff` (masseur, start, end), whole hours, stored in UTC. No reason or note.
- A-2: Two forms: whole days (from date to date, inclusive) or hours within one day, both in the
  masseur's saved time zone. At most 366 days, only ending in the future.
- A-3: Periods of one masseur may not overlap; applying the same period twice does nothing new.
- A-4: Before applying, the dialog shows the number of published free hours that will be hidden and
  lists conflicting bookings. The server checks again under the masseur booking lock.
- A-5: While active, hidden hours are unavailable everywhere a client books or searches (calendar,
  booking, nearest free time, catalog filters, "Today"). Client and walk-in bookings in that time
  are refused; a multi-hour home visit cannot cross it.
- A-6: The masseur calendar shows the time as time off; hours there cannot be toggled, and repeat
  week does not change what is published under it.
- A-7: A period can be edited (same checks) or removed; removing returns exactly the hours that are
  still published.
- A-8: Times are listed with the zone label. No notification is sent for time off itself.
- A-9: Tests: unit, integration (conflicts, race with a booking, access, clock change), e2e on phone
  and desktop in both languages, added to the smoke list.
- A-10: No new dependency. Production migration is applied only with the owner's approval.
