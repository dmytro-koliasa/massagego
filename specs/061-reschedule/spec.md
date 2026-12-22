---
grilled: true
issue: 387
---

# Reschedule a booking and keep the original time until the new one is confirmed

## Problem

To move a session the client must cancel it and then book another hour. Between the two steps
the wanted hour can be taken, and the client is left with no session.

## Current behaviour (read in code)

- Creating: `createClientBooking` (`src/lib/create-client-booking.ts`) books one or several
  hours in one transaction under `lockNotificationPrivacy`, `lockClientBookings`,
  `lockMasseurBookings`. It checks the client limit, client overlap, time off, a free
  published slot, a taken slot, home-visit and Thai rules, and queues `queueBookingCreated`.
- Cancelling: `POST /api/bookings/cancel` is own-booking only, checks the masseur's cancel
  cut-off (`isWithinClientCancelWindow`), claims `confirmed -> cancelled` atomically and queues
  `queueClientCancelledBooking`. Thai and home-visit neighbours produce a hint.
- Hours booked together share `bookingGroupId` / `bookingGroupSize`.
- Reminders: `reminderSentAt` on the booking (BR-009), `booking-reminder.ts`.
- Session card and details (#375) are the entry point named by the issue.

## Requirements (from the issue)

- Decide who may reschedule, how cut-offs apply and what happens with several linked hours.
  Show old and new date, time and zone before confirming.
- On conflict, refusal, failure or leaving the form the old booking stays valid. On success the
  time changes consistently, with no double booking.
- Availability of both sides, booking limits and home-visit conditions apply. A repeated
  request creates no duplicates.
- Both calendars and reminders update; both sides get a clear notification; stale reminders do
  not go out.
- Checked: concurrent taking of the new hour, a move across a week boundary, time limits, one
  operation failing; en and uk, phone and desktop.

## Decisions

1. **One atomic server transaction, no schema change.** A new route `POST /api/bookings/reschedule` checks the new hour (free published slot, time off, taken slot, client overlap, limits, home-visit and Thai rules) and only then cancels the old booking and creates the new one, in the same transaction. Any failure rolls everything back and the old booking stays confirmed. The old booking is never cancelled before the new one exists.
2. **Only the client moves their own booking, within the cancel cut-off.** Allowed while `now <= start - cancelCutoffHours` (same as cancelling, BR-004); afterwards no action and the same message with the masseur's phone as for cancelling. The new hour follows the normal booking rules (lead time, 120-day window, limits). A masseur cannot reschedule a client's booking; they cancel as today. Another client's or a missing booking answers 404.
3. **The whole group moves together.** Hours that share a `bookingGroupId` are moved as one request: the client picks new hours again, the same number of hours; Thai and home-visit rules for consecutive hours apply as in a normal booking. All old hours are cancelled and all new hours created in the same transaction. If the cancel cut-off has passed for any hour of the group, rescheduling is not offered.
4. **A separate reschedule page.** `/client/sessions/<id>/reschedule`, linked from the session card and details. It shows the current time at the top, the masseur's calendar where exactly as many hours are chosen as the group has, then a "Was -> Will be" block (date, time, masseur's zone) and the button "Confirm reschedule". Massage type, place, home address and note stay as they were and are not editable. Leaving the page, Back or an error changes nothing. A new page route inside the current client-page model; no new routing concept.
5. **Old hours are freed in the same transaction; no schema change.** The old hours become `cancelled` (by the client, reason `wrong_slot`, an existing value) when the new ones are created. Hours of the same group never conflict with the new choice, so a move to a neighbouring or overlapping hour works. Freed hours show as free again at once. The masseur gets a dedicated "client moved the session" notification, not a cancel and a new booking. The history (#388) shows the old hours as cancelled with the reason "wrong time"; telling a move apart from a cancel in the history is out of scope and needs a schema change later.
6. **One "client moved the session" event, not a cancel plus a new booking.** Implementation note: `NotificationEventType` is a database enum, so a new value would need a migration. The move reuses `booking_created` (masseur) and `booking_confirmed` (client), so the recipients' channel settings still apply, and marks the payload with `rescheduledFromIso` and `hourCount`; the templates then say "moved" with Was / Now lines. Intended: a "client moved the session" notice for the masseur (in-app, email, Telegram by their settings) with the old and new time in the masseur's zone, queued through the outbox inside the transaction, so a rollback sends nothing. The client gets a confirmation (in-app, plus email or Telegram by their settings) like a normal booking. The separate cancel and new-booking notifications are not sent for a move. Address and note follow the existing privacy rules (#392, #367). Reminders need no extra work: only `confirmed` bookings get one, so cancelled old hours send none, and the new booking follows the normal reminder window.
7. **A repeated request is safe through a request key; no schema change.** The page creates a random `requestId` (UUID) when it opens and sends it with the move. The new group of hours gets `bookingGroupId = requestId`. A repeat with the same key from the same client finds that group and returns the same success without creating anything. A key that belongs to another client's group or to an unrelated booking is rejected like an invalid request, without saying why. Parallel requests are serialised by the same client and masseur locks as a booking. If the new hours were cancelled or moved again before the repeat, the answer states the current situation instead of success.
8. **One PR, three test layers.** Unit: cut-off per hour of the group, excluding own hours from conflicts, the "was -> will be" comparison. Integration: success; conflict with rollback (old booking intact); cut-off passed; another client's or missing booking (404); repeat with the same key; two parallel moves to the same hour (one wins); moving a group and moving to a neighbouring hour; the reschedule notification with no separate cancel and new-booking notifications; no reminder for the old hours. E2E: the reschedule page, "was -> will be", success, a taken hour, leaving without change, a move across a week boundary; en and uk, phone and desktop. Added to `e2e/smoke-specs.txt`.

## Assumptions

- A-1: No schema or migration change; the only new routes are `POST /api/bookings/reschedule` and the page `/client/sessions/<id>/reschedule`.
- A-2: Client portal only; the route uses `requireClientSession`, a rate limit like cancelling, `withSafeRoute("POST /api/bookings/reschedule", ...)` and the operation name in the allow-list of `route-error.ts`; no phone, email, address or note in logs.
- A-3: Times are shown in the masseur's time zone with the zone named; hours stay aligned to the hour.
- A-4: New strings in `en` and `uk`; 44px touch targets, visible focus, button names start with their visible text, keyboard path for the main action.
- A-5: After a successful move the page shows the new session and a link to My sessions (`/client/dashboard#client-sessions`); the sessions list and the masseur calendar show the new hours at once.
- A-6: The "Reschedule" action appears on the session card and details only for a confirmed future session of the client within the cut-off; masseur-side and past sessions have none.
- A-7: Blocked, deleted or no-longer-listed masseur, or a client without a complete profile: the move is refused with a neutral message and the old booking stays.
