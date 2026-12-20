---
grilled: true
issue: 391
---

# Seven catalog filters that survive the return from a profile

## Problem

The catalog offers only a city and a page. To find a specialist with the needed service and free
time, a client opens cards one by one. The back link from a profile carries only `focus`, and a
selected city can switch to all cities by itself.

## Current behaviour (read in code)

- `queryMasseurCatalog` filters by city in the database, finds the nearest free slot for every
  match, ranks and paginates in memory. The server page and `GET /api/masseurs` share it.
- The URL carries `city` and `page` (`src/lib/catalog-url.ts`). The grid/table view is client state.
- The view replaces the URL with `city=all` when the selected city is not in the list.
- Available fields: `massageTypes`, `servicePlaces`, `homeVisitMinHours`, `communicationLanguages`,
  `acceptsChildren`, `name`; free time from availability slots, bookings, time off and lead time.

## Requirements (from the issue)

- FR-1: Keep the city filter and add: date and time or interval; massage type; service place;
  communication language; accepts children; masseur name; free time this week. All combine, each
  can be removed, and all can be reset together.
- FR-2: The server filters before pagination and counting, and shows only listed masseurs. A change
  of criteria returns to page one. Table and grid show the same results.
- FR-3: Date, interval and this-week filters use really bookable hours (time zone, lead time,
  bookings, time off). A home visit needs a continuous block of the required length.
- FR-4: Active conditions and the number of matches are shown. With no result, or a city that left
  the list, the conditions stay, the reason is explained and widening is an explicit action.
- FR-5: Back link and browser Back restore city, filters, page, view and the position of the
  source card. Parameters are validated.
- FR-6: Tests cover combinations, language, empty results, availability changes, a large catalog
  (query time, no per-card schedule query), `uk` and `en`, phone and desktop.
- Out of scope: language badges on grid cards.

## Decisions

1. **Date and time means "can start inside the window".** The client picks a date and may add a
   range "from – to". A masseur matches when at least one bookable start falls in the range. For a
   home visit a continuous block of the masseur's required length must start in the range. Not
   required: the whole range being free.
2. **Times are read in the masseur's time zone,** as in the booking calendar. For masseurs of one
   city (the usual case) there is no difference. The filter label says so.
3. **Massage type, place and language accept several values.** Inside one filter a masseur matches
   when any selected value is offered; between filters all must match.
4. **"This week" is the next 7 days from now** in the masseur's time zone, and is labelled that way
   ("Next 7 days"). It does not depend on the day of the week.
5. **All catalog state lives in the catalog URL** (city, filters, page, view). The link from a card
   to the profile carries that state plus the card id, and the profile's back link rebuilds it
   through the same server validator, which accepts only known parameters. Browser Back works
   because the state is in the history. The card is scrolled into view on return.
6. **Conditions are never dropped silently.** Active conditions are shown, each can be removed, and
   there is "Reset all". With no result the page says nothing matched and offers "Show all cities"
   and "Reset filters". A city missing from the list is not replaced in the URL: a notice explains
   it and offers "Show all cities" with the other conditions kept. No per-condition result counts.
7. **The massage type filter offers only the 18 standard types.** Custom types are free text and are
   not filterable; such masseurs are found by the other conditions and by name.
8. **Two pull requests under #391.** First: the seven filters, URL parameters and validation, the
   conditions panel and empty states, tests (`Refs #391`). Second: return to the source card, the
   profile back link and the card position (`Closes #391`).

## Assumptions

- A-1: Parameters: `city`, `page`, `view` (`grid`|`table`), `date` (YYYY-MM-DD), `from`/`to` (HH:mm),
  `types`, `places`, `langs` (comma-separated known ids), `kids=1`, `q` (name, at most 60
  characters), `soon=1` (next 7 days). Unknown or malformed values are dropped; `from`/`to` without a
  valid `date`, a past date, a date outside the booking window and `to` not after `from` are ignored.
  The same validator serves the page, `GET /api/masseurs` and the profile back link.
- A-2: Cheap conditions (city, type, place, language, children, name, listed) are applied in the
  database. Slot, booking and time-off data is read in batches for the remaining candidates, limited
  to the date window; there is no per-card schedule query. Ranking stays: free time first, then
  newest. Pagination and counts happen after all filters. Any change of criteria goes to page 1.
- A-3: Bookable start = the existing rule (free slot, no booking, no time off, past the lead time,
  inside the booking window). One hour is enough when the masseur offers a non-home place that the
  place filter allows (or no place filter); otherwise the masseur's `homeVisitMinHours` must be one
  continuous block starting in the window.
- A-4: "Date" and "Next 7 days" combine with all other filters by "and".
- A-5: Name is a case-insensitive "contains" match of at least 2 characters on the profile name.
  Children is a checkbox; unchecked means no condition. Languages come from
  `COMMUNICATION_LANGUAGE_CATALOG`; language badges are not added to grid cards.
- A-6: Client portal only, existing guards; no schema change, no migration, no new dependency, no new
  rate limit. All texts in `en` and `uk`; controls have labels, work by keyboard, the result count
  is announced politely, and removable conditions are buttons.
- A-7: Booking still revalidates availability on the server, so a slot that disappears between the
  catalog and the booking is refused as today.
- A-8: Tests: unit for the validator, URL round trip and availability rule (week boundary, gap
  between hours, home-visit block); integration for combinations, several values, empty results,
  pagination after filtering and a query-count check; e2e for filter, reset and empty state in `uk`
  and `en` on phone and desktop. The return-to-card tests belong to the second pull request.
