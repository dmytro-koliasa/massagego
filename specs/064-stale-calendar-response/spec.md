---
grilled: true
issue: 453
---

# A late answer for an old week must not replace the current week

## Problem

In the client booking calendar, free hours of the week the client just opened sometimes do not
show, although the server returned them. The e2e file `booking-selected-hours.spec.ts` fails
because of it in full smoke runs (issue #453). A real client can hit the same thing on a slow
connection by clicking "next week" quickly.

## Current behaviour (read in code, confirmed in a Playwright trace)

- `masseur-availability-calendar-for-client.tsx` fetches `/api/masseurs/<id>/availability` for
  the visible range in `loadSlots`. `datesSet` stores a new `range` object on every call, and the
  effect reloads on each change (also on `refreshKey`, `timeZone`), so the same week is requested
  several times.
- `loadSlots` always calls `setSlots(...)` and `setLoading(false)` when its answer arrives. The
  `cancelled` flag in the effect only stops a load that has not started; it does not stop an
  answer that is already on its way.
- Trace of a failing run: the week 28 Dec–3 Jan was requested four times and the week after it
  once. The answer with the two free hours of 4 Jan arrived, but a later answer for the earlier
  week replaced it, so the visible week showed no events.

## Requirements

- Only the answer of the most recent load may change the calendar (slots, rules callback, loading
  state). Answers of older loads are ignored.
- No change to the API, the data or the visible behaviour when answers arrive in order.
- Errors of an ignored (old) load show no toast.

## Out of scope

- Reducing the number of duplicate requests.
- Changing the e2e tests (they should pass without edits).

## Tests

- A component-level test or an e2e test that fails without the guard: the old week answers last.

## Decisions

1. The fix is in the calendar component, not in the tests: only the most recent load may apply its answer; older answers are ignored without a toast. The existing e2e tests stay unchanged.
2. Test: a new e2e file `e2e/calendar-stale-response.spec.ts` with its own fixture suite. It holds back the answer for an old week with `page.route` until the answer for the new week has arrived, then checks that the free hours of the new week stay visible. It fails without the guard. Added to `e2e/smoke-specs.txt`.

## Assumptions

- A-1: No database, API, dependency or architecture change; one client component and one e2e file.
- A-2: "Most recent load" is a counter in a ref, incremented per `loadSlots` call; the same check also decides whether `setLoading(false)` runs, so a stale load cannot hide the spinner of the current one.
- A-3: The test mocks only the order of answers; slots come from the database through the existing fixture.
- A-4: The duplicate requests stay as they are (out of scope).
- A-5: Checks: tsc, lint, unit, integration, build, new e2e, full smoke with `--retries=0` run twice to confirm the old flake is gone. One PR, `Closes #453`.
