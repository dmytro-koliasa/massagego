---
grilled: true
issue: 386
---

# Subscribe to a masseur's free time

## Problem

When a masseur has no suitable free time, the client has to check the schedule by hand again
and again.

## Current behaviour (read in code)

- Free time is computed from published `AvailabilitySlot` rows minus non-cancelled bookings and
  time off (`src/lib/masseur-catalog.ts`, `loadSchedule`, `nearestAvailabilityForMasseur`); home
  visits need a run of `homeVisitMinHours` consecutive hours; lead time and the 120-day booking
  window apply (`isClientBookableSlot`).
- Hours change in many places: the masseur publishes or removes hours
  (`masseur-availability-store.ts`), a booking is cancelled by either side or by a block, a
  masseur resolves a booking, time off ends or changes, a reschedule frees hours (#387).
- Notifications: `NotificationOutbox` (email and Telegram, retry, delivery keys) and the in-app
  inbox, with `NotificationEventType` being a database enum and per-event channel preferences.
- Background work: Vercel crons `/api/cron/notifications` (every 5 minutes) and
  `/api/cron/cleanup` (daily).
- No subscription of any kind exists.

## Requirements (from the issue)

- The client picks a masseur, dates and a time interval. Before subscribing the conditions, the
  term and the channel are visible.
- When an hour is published or freed, current availability, booking lead time and the home-visit
  length are checked. A repeated event does not produce a flood of identical notices.
- The link in the notice opens the right week; availability is checked again before booking; a
  taken hour comes with a clear explanation.
- Subscriptions can be viewed and switched off. Expired ones and unavailable profiles send
  nothing more.
- Checked: cancellation that frees the time and one that does not, a repeated delivery, an
  opt-out; en and uk, phone and desktop.

## Decisions

1. **One new table and one new enum value, additive migration.** A new `FreeTimeSubscription` table (client, masseur, date range, time interval, expiry, channels, what was last reported) and one new `NotificationEventType` value. Existing data is not touched. The migration is applied to the local test database only; applying it to production needs the owner's separate approval.
2. **Subscriptions are checked by the existing 5-minute cron, not by hooks in every place that changes hours.** For each active subscription the current free time is recomputed (published hours minus bookings and time off, lead time, the booking window, the home-visit run). A matching window that was not reported before produces one notice, and the subscription remembers which windows were reported. Any path that frees an hour is covered, and a repeated event cannot produce a flood. A delay of up to 5 minutes is accepted. Each run processes a bounded batch of subscriptions.
3. **Conditions: masseur, dates, time of day; a short term and a limit.** The client picks the masseur (from the masseur's page), a date range inside the 120-day booking window, and a time-of-day interval in the masseur's zone (the whole day by default). For a home visit the window must hold the masseur's required run of consecutive hours. The term ends with the chosen range and never exceeds 30 days. At most 10 active subscriptions per client and one per client and masseur pair (subscribing again updates the conditions). Conditions, term and channels are shown before subscribing. Only a listed, not blocked and not deleted masseur can be subscribed to.
4. **Channels by the client's settings, at most one notice per subscription per 6 hours.** In-app always; email and Telegram follow the client's per-event settings (a new row in the notification settings, on by default). Windows that appear within the 6 hours are merged into the next notice, which names at most the 5 nearest windows and links to the right week. The subscription stays active until its term ends or the client switches it off, since the client may not manage to book in time.
5. **The link opens the masseur's page on the right week; booking stays the normal flow.** `/client/masseur/<slug>?week=<date>`; the calendar opens on that week (the value is validated: a date inside the booking window, otherwise the current week). The booking is created only the usual way: the client picks the hours and confirms, and the server checks availability again. If the window was taken meanwhile, the calendar shows the real state with a neutral line above it ("This time is already taken. Current free hours are shown"). The subscription keeps working. Nothing is booked automatically.
6. **A list in the client cabinet and on the masseur page; switching off needs a sign-in.** A block "Free-time subscriptions" under My sessions lists each subscription (masseur, dates, time of day, term) with "Switch off"; the masseur page shows "You are subscribed until ..." with the same button. The email and Telegram text link to that list (sign-in as for every other link). There is no one-click unsubscribe by a token, so no new secret is stored. A switched-off subscription is marked so and is no longer checked; channels can also be turned off in the notification settings.
7. **Unavailable profiles and accounts are switched off silently.** On each check the cron skips a subscription and marks it inactive when the masseur is blocked, deleted or not listed, or the client is blocked or deleted. Nothing is sent and no reason is given to the client. Deleting a client account deletes their subscriptions with the other data (as for favorites, `account-deletion`). A masseur coming back does not revive a subscription; the client switches it on again. Expired subscriptions are marked expired and removed by the daily cleanup after 30 days.
8. **One PR, three test layers.** Unit: the pure window calculation (time of day in the masseur's zone, the date range, the home-visit run, lead time, excluding windows already reported, at most 5 windows, the 6-hour rule). Integration on the test database with the new migration: creating and limits (10 per client, one per pair), ownership, updating conditions; the cron sends one notice when a cancellation frees an hour, none when the cancelled hour stays unavailable, none on a repeated run, none for a window outside the conditions; unavailable profiles, expired and switched-off subscriptions stay silent; deleting the client account deletes the subscriptions; the cleanup removes old ones. E2E: subscribing on the masseur page, the list and switching off, the notice link opening the right week, a taken window showing the neutral line; en and uk, phone and desktop. Added to `e2e/smoke-specs.txt`.

## Assumptions

- A-1: Schema change: one new table and one new `NotificationEventType` value, additive; the migration is applied to the local test database only. Applying it to production needs the owner's separate approval.
- A-2: Client portal only; routes use `requireClientSession`, a rate limit, `withSafeRoute` with the operation names in the allow-list of `route-error.ts`; no phone, email or address in logs or in the notice text.
- A-3: Time of day and dates are evaluated in the masseur's time zone and shown with the zone named.
- A-4: New strings in `en` and `uk`; 44px targets, visible focus, the form has labels and a keyboard path.
- A-5: The cron processes a bounded batch per run (oldest checked first) so a large number of subscriptions cannot stall the outbox processing.
- A-6: The notice uses the outbox with delivery keys, so a retried delivery does not duplicate it; in-app copy as for other events.
- A-7: The existing favorites and rebook entry points are untouched.

## Implementation note

The first check of a new or updated subscription only records the windows that are already free; it sends no notice. The subscription is about time that frees up later (the client can book already-free time at once).
