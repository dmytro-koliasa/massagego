---
grilled: true
---

# Spec: Home-visit travel as multi-hour block (#298)

Status: owner grilled and accepted (2026-12-08). Plan next, then implementation. Follow-up to [#283](https://github.com/dmytro-koliasa/massagego/issues/283) / [specs/017](../017-home-visit-booking/spec.md). Travel **cost** stays deferred (BR-012). Issue title still says “buffer”; product model is **consecutive hours + travel note**, not minute padding.

## Goals

When the place of service is a **home visit**, the client must book enough consecutive hours for session + road time, see the masseur’s travel expectations, and be told to call the masseur about travel — without maps, prices, or invisible minute buffers.

## Current state (facts)

- Bookings store `servicePlace` + optional `clientAddress` (#283).
- Sessions are fixed 60-minute slots; conflicts use hour exclusion constraints; nearest free time (#281) is single-hour today.
- Thai multi-slot is hint-only ([BR-014](../../docs/business/decisions.md#br-014)); rows are not grouped.
- Masseur copy uses paired `*En`/`*Uk` columns (e.g. description). No map/routing APIs.

## Out of scope

- Travel cost / prices / payments (BR-012 / BR-015).
- Map or routing APIs / ETA by address.
- Changing the 60-minute slot length.
- Editing place/address after create.
- Expanding masseur copy beyond en/uk (separate “one i18n model for all masseur texts” initiative).
- Auto-cancelling sibling hours; booking group ids.

## Decisions

1. **No minute/ETA buffer.** Travel is covered by a **multi-hour consecutive** booking for `home_visit`, not padded invisible minutes or routing.

2. **Call-out + masseur note.** Non-dismissible notice while booking a home visit: client must **call the masseur** about travel time. Split of hours (road vs massage) is outside the app.

3. **Minimum hours = total block (road + session).** Masseur sets home-visit minimum **2 or 3** consecutive clock-hours (default **2**). That number is the **whole** booking block, not “massage length plus extra travel on top”. Example: min **2** ≈ one hour understood as road + one hour as massage (exact split agreed off-app); min **3** when they want a longer total. Client and walk-in creates with `home_visit` must send ≥ that many consecutive hour starts; **server rejects** otherwise. Booking **more** than the minimum remains allowed.

4. **Place ≠ massage type.** Axes stay separate. For `home_visit`, **massage type is required** (UI + server). Thai hints may still fire; they do not raise the server minimum above the masseur’s 2|3 setting.

5. **At order, show:** (1) minimum consecutive hours, (2) masseur travel note. No separate “minutes on the road” field.

6. **Walk-ins:** same server rules as client; walk-in UI supports multi-hour home-visit booking; travel note visible for consistency.

7. **Grid / nearest free:** hour grid unchanged (no travel cells). With `home_visit` selected, UI guides ≥ N consecutive free hours; **nearest free time** finds the first run of **N** consecutive free hours.

8. **Travel note fields:** `homeVisitTravelNoteEn` + `homeVisitTravelNoteUk`, max 200 each (like description). Both required when `home_visit` is enabled.

9. **Listing:** if `servicePlaces` includes `home_visit`, listed/complete profile requires both travel notes (+ min hours, default 2). Enforced via profile validation and listing gaps.

10. **Partial cancel:** like Thai — independent rows, neighbour persistent hint (+ cutoff/phone); no auto-cancel of the block.

11. **Legacy / test data (accepted).** Migration adds nullable notes + default min hours **2**; **do not** invent placeholder copy. Masseurs **without** `home_visit` are unchanged. Anyone who already has `home_visit` without notes gets a listing gap until they fill notes (expected rare right after #283). For QA/E2E: add a dedicated **home-visit test masseur** (fixture/seed) with `home_visit`, both notes, min hours, and bookable availability — not a silent backfill of all users.

## Contract (from decisions)

- **Prisma `User`:** `homeVisitMinHours` (int, 2|3, default 2); `homeVisitTravelNoteEn` / `homeVisitTravelNoteUk` (nullable string).
- **Profile API + Zod:** read/write these fields; refuse enabling `home_visit` without both notes.
- **Create APIs:** `POST /api/bookings` and `POST /api/masseur/bookings` — if `servicePlace === home_visit`, require massage type + ≥ N consecutive aligned hours; re-check N from DB.
- **Nearest free / availability:** N-run search when home-visit path applies (plaque/booking as planned).
- **Authority:** all min-hour and type rules enforced on the server.
- **i18n:** new en/uk UI strings for notice, min hours, gaps; masseur notes are content fields.
- **Tests:** unit (validation/consecutive), integration (reject short home visit; listing gap), e2e against the home-visit fixture masseur (persistent notice + min hours + note visible + successful multi-hour book).

## Acceptance criteria

- [x] Masseur can set min hours 2|3 and both travel notes; `home_visit` without notes cannot stay listed/complete.
- [x] Client and walk-in home visit require massage type + ≥ N consecutive hours (server 4xx otherwise).
- [x] Non-dismissible call-masseur notice + min hours + travel note shown on book UI.
- [x] Nearest free time (home-visit path) uses N consecutive free hours.
- [x] Partial cancel keeps Thai-like neighbour hints; no group cancel.
- [x] E2E/fixture home-visit masseur exists for testing; other users without `home_visit` unaffected.
- [x] en + uk UI copy; no prices/maps.

## Grill notes (skipped / covered)

- **Conflicts / double-book:** still hour exclusion; consecutive check is application-level on create.
- **Timezones:** masseur zone for slot alignment (unchanged).
- **Freshness:** existing booking/profile refetch patterns; no new ISR for portals.
- **Notifications:** no new event type required for MVP; existing create payloads already carry place/address (#283); travel note is profile copy shown at book time (not re-stored on booking unless plan says otherwise).
- **Custom lint/CI:** none.

