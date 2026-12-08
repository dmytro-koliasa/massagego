# Plan: Home-visit travel as multi-hour block (#298)

Implements [spec.md](spec.md) decisions 1–11. Travel **cost** stays BR-012. No maps/ETA.

## Primary goal

A client (or walk-in) booking a home visit must take a consecutive multi-hour **total block** (road + session together, e.g. 2 hours = ~1 road + ~1 massage), see the masseur’s travel note and that minimum, and get a lasting prompt to call the masseur — without inventing minute buffers or prices.

## What exists today

- Place + address on booking (#283): `Booking.servicePlace` / `clientAddress`; create validation in `src/lib/validation/booking.ts` + `src/lib/booking-place.ts`; UI in `masseur-booking-view.tsx` and walk-in `slot-action-dialog.tsx`.
- Consecutive helpers: `hasConsecutiveHourPair` in `src/lib/thai-hints.ts` (pair only; generalize for N≥2/3). Thai create is **hint-only** (BR-014); cancel neighbour hints in cancel API + client calendars.
- Listing gaps: `src/lib/masseur-listing.ts` (`masseurListingGaps`, address rule via `placesRequireAddress`).
- Profile: `src/app/api/masseur/profile/route.ts` + `src/lib/validation/profile.ts`; dashboard address/places UI in `profile-address-section.tsx` / `masseur-dashboard.tsx`.
- Nearest free: `findNearestFreeSlots` in `src/lib/masseur-catalog.ts` (single next free hour today); plaque via `NearestFreeTime` on book/public/catalog.
- E2E fixtures: `e2e/helpers/ensure-booking-fixture.ts` (+ existing `booking-home-visit.spec.ts` for address-only).

## Allowed patterns (copy, don’t invent)

- Paired En/Uk content fields like `descriptionEn` / `descriptionUk` (Prisma `User`, profile Zod, dashboard inputs).
- Listing gap + profile refuse empty required content — mirror address-when-places-need-street (#282).
- Multi-slot client create already sends `slotStarts[]`; extend consecutive length check server-side (do not rely on toast-only).
- Persistent Thai-style hints: `showPersistentThaiHint` / cancel `neighborHint` — reuse for home-visit call-out and partial-cancel neighbour messaging.
- Fixture suite pattern in `ensure-booking-fixture.ts` for a dedicated home-visit masseur.

## Slices

### 1. Schema + shared rules + listing

- Prisma `User`: `homeVisitMinHours` Int default `2` (only 2|3 in Zod); `homeVisitTravelNoteEn` / `homeVisitTravelNoteUk` nullable String. Migration: defaults only — **no** invented note text.
- Helpers (prefer `src/lib/booking-place.ts` or small `home-visit-rules.ts`): parse/clamp min hours; `hasConsecutiveHourRun(starts, n)`; “home visit create payload OK?” (type required + run length ≥ N). **N = total consecutive hours in the block** (travel + massage combined), not an add-on beside the session.
- `masseurListingGaps` / completeness: if places include `home_visit` and either note missing/blank → new gap (e.g. `home_visit_travel_note`). Min hours always defaulted so not a gap by itself.
- Profile Zod + PATCH: write notes + min hours; refuse enabling/keeping `home_visit` without both trimmed notes.
- Unit tests: consecutive N; listing gap; profile refuse.

**How this serves the primary goal:** masseur can store the minimum and travel copy; incomplete home-visit profiles don’t stay “listed”.

### 2. Create APIs (client + walk-in)

- `POST /api/bookings` and `POST /api/masseur/bookings`: load masseur `homeVisitMinHours` (+ places); if `servicePlace === home_visit`, require non-empty massage type and ≥ N consecutive hour-aligned `slotStarts` / multi-hour walk-in equivalent; stable error codes (e.g. `HOME_VISIT_MIN_HOURS`, `massage_type_required`).
- Walk-in today is single `slotStart` — extend schema/API to accept multiple consecutive starts for home visit (or equivalent array), same consecutive rule.
- Integration: short home visit → 4xx; missing type → 4xx; happy N-hour create; non–home visit unchanged at 1 hour.

**How this serves the primary goal:** server blocks under-length home visits even if the UI is wrong.

### 3. Nearest free time + book/walk-in UI

- Extend `findNearestFreeSlots` (or a parallel helper used by book plaque) to find first run of **N** consecutive free hours when the viewer is on a home-visit booking path / masseur offers home visit as configured in plan implementation (book page: use masseur’s min hours when place selected is `home_visit`; catalog/public plaque: keep single-hour unless product later passes place — **default for catalog/public: keep current single-hour** to avoid surprising non–home-visit shoppers; book page + selected `home_visit` uses N).
- Client book UI: when `home_visit` selected — non-dismissible call-masseur notice; show min hours + travel note (locale); require massage type; block submit until ≥ N consecutive selected; clear errors.
- Walk-in: multi-hour selection when place is home visit; same notice/note/min/type rules.
- Cancel path: for home-visit massage hours, reuse Thai-like neighbour persistent hint (same masseur/client/adjacent hour; type may be any — key off `servicePlace === home_visit` on the cancelled row).
- en + uk dictionary keys.

**How this serves the primary goal:** clients see expectations and cannot submit a too-short block; nearest free on the book path matches N.

### 4. Fixture + e2e + docs close-out

- `ensureBookingFixture` suite (e.g. `homeVisitTravel`): masseur with `home_visit` (+ other place if needed), both notes, min hours 2 or 3, addresses per existing rules, open availability with ≥ N consecutive hours.
- E2E: open book → see persistent notice + note + min; reject/prevent single-hour; book N consecutive successfully; optional cancel-neighbour hint smoke.
- Smoke list: add only if needed for CI coverage (prefer one focused spec).
- Docs touch: `docs/business/data-model-changes.md`, `booking-lifecycle.md`, `testing.md`; link from #298.

**How this serves the primary goal:** we can prove the flow on a dedicated user without backfilling everyone.

## Suggested order

1 → 2 → 3 → 4 (schema/listing before APIs; APIs before UI; fixture/e2e last).

## Out of scope

Minute buffers · maps/ETA · prices (BR-012) · booking group ids · auto multi-cancel · catalog/public plaque forced to N for all places · multilingual model beyond en/uk · Cache Components.
