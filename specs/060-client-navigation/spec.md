---
grilled: true
issue: 389
---

# Client cabinet: first screen and navigation

## Problem

After sign-in the client sees the profile form, then the masseur catalog with pagination, and
only below them "My sessions". To check a booking the client scrolls past both blocks and looks
for the right week. When several hours are booked at once, a wrong choice can only be fixed in
the calendar grid.

## Current behaviour (read in code)

- `client-masseurs-view.tsx` renders, in this order: the page title with the notifications
  link, `ClientUpcomingSessions` (nearest visit and a short list, #377), `ClientProfileCard`,
  the catalog section (`#client-masseurs-focus`, filters, favorites mode, pagination, #391 and
  #381), and the "My sessions" section (`#client-sessions`) with the Calendar / Cancelled
  switch (#388) and the booking results history.
- The upcoming block already offers "Find a masseur" when there are no visits.
- A session card opens details (`/client/sessions/<id>` or a dialog) with "View profile" and
  "Book again" (#375, #382) when the profile can be opened.
- The booking form lives on the masseur profile (`masseur-booking-view.tsx`) with the client
  calendar (`masseur-availability-calendar-for-client.tsx`); the selected hours are
  `selectedSlotStarts`. Errors such as `slot_unavailable` and `slot_taken` are shown as one
  toast.
- The catalog already restores its state through the URL and a back link (#391).

## Requirements (from the issue)

- Nearest visit above the long blocks; with no visits, a way to find a masseur; direct access
  to "My sessions", "Find a masseur" and "Profile" inside the current cabinet.
- "My sessions" joins upcoming list, calendar, past and cancelled bookings within retention. A
  notification opens the right session in the right section.
- From a session: profile of an available masseur and booking again; when the profile became
  unavailable, say so and keep a way to search. From search: a way to the favorites.
- In the list of chosen hours: remove one hour, go to its week, clear all. An hour from another
  week can be removed without paging the calendar. Home-visit eligibility is recalculated.
- On conflict: say which time became unavailable, keep the other valid hours, offer to fix the
  choice. Checked with a choice over two weeks.
- Returning from a card restores the search section, filters, page, view and position. Switching
  sections in the cabinet keeps the profile draft.
- Checked: sign-in with and without bookings, opening from a notification, going to own
  sessions after a booking, Ukrainian and English, phone and desktop.

## Decisions

1. **Two PRs.** PR 1: cabinet navigation (section bar, one sessions section, notification
   opens the right session and section, unavailable-profile explanation, search to favorites,
   context and draft kept). PR 2: the list of chosen hours on the booking screen (remove one,
   go to its week, clear all, home-visit recalculation) and conflict handling that names the
   unavailable hours and keeps the rest. Merged one after the other.
2. **A bar of anchor links under the title, and a new block order.** Three links ("My
   sessions", "Find a masseur", "Profile") scroll to their blocks on the same page; no new
   routes and no change to the routing model. On a phone the bar is one row that fits without
   horizontal page scroll. The blocks go in this order: nearest visit, My sessions, Find a
   masseur, Profile. All blocks stay mounted, so the profile draft and the catalog state are
   not lost when the client moves between sections. Each block has an `id` and a scroll margin
   under the sticky header (`scroll-mt-24`), and a URL hash opens the right one.
3. **Notification links stay; the details page gets a way back.** Links from notifications
   and the route `/client/sessions/<id>` do not change. The details page (client portal) adds
   "Back to my sessions" to `/client/dashboard#client-sessions`, and `/client/dashboard?sessions=cancelled#client-sessions`
   for a cancelled session, where the "Cancelled" tab opens from the `sessions` parameter. An
   unavailable or removed session shows the same link back. Unknown `sessions` values are
   ignored (the calendar opens).
4. **A neutral note and a link to the search when the profile is unavailable.** On a finished
   or cancelled session in the client portal, when `profileHref` is empty, the card shows
   "This masseur's profile is not available right now" (en and uk) and a "Find a masseur" link
   to `/client/dashboard#client-masseurs`, in the dialog and on the details page. The reason (block,
   deletion, hiding) is never named. Upcoming and ongoing sessions are unchanged.
5. **The existing "All / Favorites" switch is the only way to the favorites.** No new control.
   A test confirms it is visible above the catalog list on phone and desktop, reachable by
   keyboard, keeps the city and filters, and that the "Find a masseur" link of the section bar
   lands on it.
6. **Context is kept by the existing mechanisms and proved by tests.** No new storage. An e2e
   check covers: return from a masseur card (city, filters, page, view and the `focus`
   position from #391); moving through the section bar to Profile and My sessions and back
   keeps an unsaved profile edit; a link with `#client-sessions` opens that section clear of
   the sticky header. A defect found by these checks is fixed in the same PR.
7. **A compact list of chosen hours between the calendar and the form.** It appears when at
   least one hour is chosen. Rows are sorted by time and read like "Mon, 30 Dec, 10:00–11:00
   (masseur's zone)". Each row has "Remove" and "Go to week" (the calendar jumps to that hour's
   week). Above the list: "Clear all" (no confirmation, the choice is easy to repeat) and a
   count "Hours chosen: N" in `aria-live="polite"`. It fits a phone without horizontal scroll.
   The calendar gets a controlled jump to a date instead of manual paging.
8. **Conflicts are found by refreshing availability, not by changing the booking response.**
   After `slot_unavailable` or `slot_taken` the client refreshes the calendar
   (`calendarRefreshKey`) and compares the chosen hours with the free ones. Hours that are no
   longer free are removed from the choice and named in a message above the list ("This time
   is no longer available: Mon, 30 Dec, 10:00"); the other valid hours stay chosen. Nothing is
   created for the failed attempt (the booking transaction rolls back as a whole). The server
   route and the schema do not change.
9. **A live hint for home visits, with the rule still on the server.** While "home visit" is
   the place and a run of consecutive chosen hours is shorter than `homeVisitMinHours`, a
   hint under the list says so ("A home visit needs at least {n} hours in a row"). It is
   recalculated after each removal, clear-all, calendar change and place change. The submit
   button is not blocked; the server still rejects a short run with `HOME_VISIT_MIN_HOURS`.
   Runs are counted over adjacent hours in the masseur's time zone.
10. **Tests per PR, three layers.**
    - PR 1: e2e `client-navigation.spec.ts` (section bar and block order, anchors,
      `sessions=cancelled`, "Back to my sessions", the unavailable-profile note, favorites switch,
      return from a card, profile draft kept; en and uk, phone and desktop; sign-in with and
      without bookings) and a unit test of the `sessions` parameter parsing.
    - PR 2: pure helpers in `src/lib/selected-hours.ts` (sorting, grouping by week, runs of
      consecutive hours, comparing the choice with free hours) with unit tests; e2e
      `booking-selected-hours.spec.ts` (list, remove, go to week, clear all, conflict across
      two weeks, home-visit hint; en and uk, phone and desktop).
    - Both e2e files go into `e2e/smoke-specs.txt`, serial where a shared client is used.

## Assumptions

- A-1: No schema, migration or API change in either PR; routes and the routing model stay.
- A-2: The client portal only; masseur cabinet navigation is out of scope.
- A-3: The notifications link and the notification inbox keep working as before (#374).
- A-4: New strings are added to `en` and `uk`; the section bar is a `nav` with a label, links
  have a visible focus and a 44px touch target.
- A-5: "Go to week" and "Remove" work for hours that are not in the visible week.
- A-6: The result history ("Booking results") stays under My sessions as it is.
- A-7: PR 2 starts only after PR 1 is merged.
