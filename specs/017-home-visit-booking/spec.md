---
grilled: true
---

# Spec: Home-visit booking — place + client address (#283)

Status: owner grilled and accepted this MVP scope (2026-12-07). Plan next, then one implementation PR. Follow-up to #282. Travel **time** buffer → [#298](https://github.com/dmytro-koliasa/massagego/issues/298). Travel **cost** stays deferred with BR-012.

## Goals

When someone books a **home visit**, the masseur knows **where to go**: the booking records a place of service and, for home visits, a client street address. That address is shown to the masseur in the app and in booking notifications. This slice does **not** change availability buffers, nearest free time, or prices.

## Current state (facts)

- Masseur place types: `home_visit`, `private_office`, `clinic`, `sports_center` (`src/lib/service-places.ts`, #282).
- Masseur street addresses: up to five `MasseurAddress` rows; required unless the only place is home visit.
- Client booking (`Booking`): name, phone, slot, massage type, note — **no** place-of-service field, **no** client address, **no** price.
- [BR-012](../../docs/business/decisions.md#br-012): **no session prices** in the app. Late fees / payments deferred ([BR-015](../../docs/business/decisions.md#br-015)).
- Availability / conflicts / nearest free time (#281): 60-minute slots, no travel buffer.

## Out of scope (this issue / MVP)

- Travel-time buffers on the grid, conflict checks, or nearest free time.
- Travel cost, session prices, payments, payment providers (BR-012 / BR-015).
- Client saved-address book / profile addresses.
- Service-area limits (districts, km, maps).
- Editing place or address after create.
- Showing client address on public cards, catalog, or admin lists by default.

## Decisions

1. **First slice (MVP).** Place of service + client address on the booking for home visits + show to masseur (UI + notifications). Road time and money → later issues.

2. **Client address storage.** Only on the booking (not client profile). Required when place is `home_visit`. No address book in MVP.

3. **Place of service on booking.** Always choose one of the masseur’s enabled `servicePlaces` (even if only one). Address required only for `home_visit`. Other places keep using masseur workplace addresses (#282) for “where”.

4. **Who sees / retention.** Masseur on that booking + owning client; masseur notifications include address for home visits. Not on public card / catalog / admin lists by default. Follows existing booking / account-deletion anonymisation (no timed wipe).

5. **Service area.** Not in MVP. Free-text address; city context unchanged.

6. **Notifications.** Home-visit **created** and **reminder** to the masseur include the full address on existing channels. Client confirmation echoes place + address. Non–home-visit: place label where useful, no client street.

7. **Walk-ins.** Same place + address rules as client self-book.

8. **Immutable after create.** Change place/address only by cancel + rebook (existing cancel rules).

9. **Data / API.** `Booking.servicePlace` + `Booking.clientAddress` (nullable). Validate on `POST /api/bookings` and `POST /api/masseur/bookings`. Include in allowed booking payloads. Anonymise `clientAddress` on account delete like other booking PII. Legacy backfill: default `servicePlace` from masseur places (prefer first non–`home_visit`, else `home_visit`); never invent streets.

10. **Delivery.** One PR: migration + Zod/API + client book UI + walk-in UI + masseur/client session display + notification copy. Tests: unit (validation), integration (create + visibility), e2e happy-path home visit with address.

## Acceptance criteria

- [ ] Client (and walk-in) can select a place of service from the masseur’s places.
- [ ] Home visit requires a non-empty client address stored on the booking; server rejects otherwise.
- [ ] Masseur sees the address for that booking in UI; create/reminder notifications include it.
- [ ] Client sees their chosen place and address on their booking views / confirmation.
- [ ] Address is not exposed on public masseur card or catalog APIs.
- [ ] Place/address cannot be patched after create.
- [ ] en + uk copy; unit + integration + e2e coverage as in decision 10.
- [ ] No price fields; no travel buffer behaviour changes.

## Grill notes (skipped / covered)

- **Conflicts / double-book:** unchanged exclusion constraint; place/address do not affect slot overlap.
- **Timezones:** unchanged (masseur zone for slots).
- **Freshness:** booking create already drives notifications; no ISR for portal booking UIs.
- **Custom lint/CI checks:** none.
- **Authority:** all create rules enforced in route handlers / shared booking helpers, not only the browser.
