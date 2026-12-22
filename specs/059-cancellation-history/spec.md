---
grilled: true
issue: 388
---

# Cancellation history for the client

## Problem

"My sessions" leaves cancelled bookings out. A client cannot quickly see which visit was
cancelled, by whom and when, and cannot go from it to a new booking.

## Current behaviour (read in code)

- `GET /api/bookings` (client list for the calendar) filters `status: { not: "cancelled" }`.
- `client-sessions-calendar.tsx` renders that list; there is no cancelled view.
- `session-details.server.ts` already returns, for one booking the viewer owns: `cancelledAt`,
  `cancelledBy`, `cancelReason`, `cancelReasonText` (hidden when the author's account is
  deleted), `profileHref` (only when the masseur can still be booked) and the status
  `cancelled`. `session-details-card` shows them, and "Book again" (#382) is offered for
  cancelled sessions.
- Retention (`booking-cleanup.ts`, `booking-constants.ts`): cancelled bookings are hard-deleted
  7 days after `cancelledAt` unless a hold, an open complaint, an unresolved delivery or a
  pending block follow-up keeps them (BR-011, #176). The history cannot show older ones.

## Requirements (from the issue)

- A separate tab or filter in "My sessions" for cancelled bookings, clearly different from
  upcoming sessions.
- Per record: original date, time and zone, masseur, cancellation date, who cancelled and the
  allowed reason. No internal notes or other people's data.
- Open the details and book again with an available masseur; no repeat cancel is offered.
- Explain the limited history period; do not extend retention. Handle stale links, an
  unavailable profile and an empty list.
- Check cancellation by each side and behaviour after the regular cleanup.
- Ukrainian and English, phone and desktop.

## Decisions

1. **A switch "Calendar / Cancelled" above the calendar.** The "Cancelled" tab is a plain list,
   newest cancellation first. A card shows the original date, time and zone, the masseur's name,
   "Cancelled {date} · by you / by the masseur" and the allowed reason. A click opens the same
   session details as in the calendar (with "Book again"). The calendar itself stays without
   cancelled bookings. The list is read by its own request (`status=cancelled`), not by a
   calendar date range.
2. **One general note about the period, no per-record dates.** Above the list: "Cancelled
   bookings are kept for 7 days after cancellation, then removed" (en and uk), built from
   `CANCELLED_BOOKING_RETENTION_DAYS` so it cannot drift. An empty list says there are no
   cancellations in the last 7 days. Retention is not changed or extended.
3. **A new route `GET /api/bookings/cancelled`, client portal only.** It checks the client
   session explicitly and returns this client's bookings with `status = cancelled` and
   `cancelledAt` within the retention window, newest first, at most 50. The response carries
   only: `id`, `start`, time zone, masseur name (null when the account is deleted),
   `cancelledAt`, `cancelledBy`, `cancelReason`, `cancelReasonText` (null when its author's
   account is deleted, as in session details). No address, note or phone. It is wrapped in
   `withSafeRoute("GET /api/bookings/cancelled", ...)` and the operation is added to the
   allow-list in `route-error.ts`. The existing `GET /api/bookings` stays unchanged.
4. **Every cancelled booking in the window is listed, even when the masseur is unavailable.**
   A deleted masseur is shown as "Masseur unavailable" (`uk` and `en`); a blocked one keeps the
   name. The card still opens the details. "Book again" shows there only when the profile
   opens (`profileHref`), as today. A reason whose author's account is deleted is hidden. No
   extra text about blocking.
5. **The list is read afresh each time the "Cancelled" tab opens.** Nothing is cached between
   switches, so a cancellation made from the calendar shows at the next opening. If the
   details of a card answer "not found" (removed by cleanup meanwhile), the existing
   "no longer available" message is shown together with the retention note from decision 2,
   and the card leaves the list. A failed load shows the existing generic load error with a
   retry. No timer refresh.
6. **One PR with three test layers.**
   - Integration (route): cancellation by the client and by the masseur; the 7-day window;
     newest first and the limit of 50; other clients' bookings never appear; no address, note
     or phone in the response; a reason hidden when its author's account is deleted; refused
     without a client session; after `processBookingCleanup` the removed bookings no longer
     appear.
   - Unit: the pure card formatting (who cancelled, neutral name for a deleted masseur).
   - E2E (`e2e/cancellation-history.spec.ts`, added to `e2e/smoke-specs.txt`): the tab in en
     and uk on phone and desktop without horizontal scroll; client and masseur cancellations
     are listed; a card opens the details with "Book again"; an empty list explains the
     period.

## Assumptions

- A-1: No schema or migration change; only reads of existing columns.
- A-2: The 7-day window uses `CANCELLED_BOOKING_RETENTION_DAYS` with `cancelledBookingEligibleBefore`
  (the same cut-off as the cleanup), so the list and the cleanup cannot disagree.
- A-3: Bookings kept longer by a hold or an open complaint are still listed only inside the
  window; nothing is shown beyond it and retention is not extended.
- A-4: The route is client-portal only; masseur-side history is out of scope.
- A-5: Masseur names use the existing locale-neutral name; dates use the masseur's time zone as
  in session details.
- A-6: New keys in `en` and `uk` only; the tab switch is keyboard-reachable with a visible focus
  and uses `aria-selected`/`role="tablist"`.
- A-7: No new rate limit; the read follows the neighbouring client reads.
