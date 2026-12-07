# Plan: Home-visit booking — place + client address (#283)

Implements [spec.md](spec.md) decisions 1–10. Travel buffer is [#298](https://github.com/dmytro-koliasa/massagego/issues/298), not this plan.

## Primary goal

A client (or walk-in) can book a home visit with a street address on the booking; the masseur sees where to go in the app and in create/reminder notifications — without changing prices or travel-time rules.

## What exists today

- Place types + masseur addresses: `src/lib/service-places.ts`, `ADDRESS_MAX = 150` (`src/lib/validation/common.ts` / profile schema).
- Client create: `POST /api/bookings` (`src/app/api/bookings/route.ts`) + `bookingCreateSchema` (`src/lib/validation/booking.ts`); UI `MasseurBookingView` (`src/components/masseur-booking-view.tsx`).
- Walk-in: `POST /api/masseur/bookings` + `masseurBookingCreateSchema`; UI `slot-action-dialog.tsx` / calendar.
- Lists omit `note` today; notifications built in `src/lib/notifications/outbox.ts` + `templates.ts` (no address yet); walk-ins skip client notify.
- Account delete anonymises booking `clientName` / `clientPhone` in `src/lib/account-deletion.ts` — extend to `clientAddress`.

## Slices

### 1. Schema + validation

- Prisma: `Booking.servicePlace` (string) + `Booking.clientAddress` (nullable string). Migration with legacy backfill per spec decision 9 (prefer first non–`home_visit` from masseur `servicePlaces`, else `home_visit` + null address).
- Shared refine helper: place ∈ masseur places; if `home_visit` then trimmed `clientAddress` required, max `ADDRESS_MAX`.
- Extend `bookingCreateSchema` and `masseurBookingCreateSchema`; unit tests for accept/reject cases.

**How this serves the primary goal:** bookings can store place and address.

### 2. Create APIs + anonymisation

- Wire fields into `POST /api/bookings` and `POST /api/masseur/bookings` creates (server re-checks masseur places from DB).
- GET payloads that feed client sessions / masseur calendar / dialogs: include `servicePlace` + `clientAddress` only for allowed viewers (spec decision 4). Do **not** add to public/catalog APIs.
- `deleteOwnAccount`: clear/null `clientAddress` (and keep name/phone anonymisation).
- Integration tests: home visit without address → 4xx; wrong place → 4xx; happy create; catalog/public responses stay address-free.

**How this serves the primary goal:** server enforces rules; PII stays off public surfaces.

### 3. UI (client book + walk-in + display)

- Client book form: place selector from masseur `servicePlaces`; address field when `home_visit`; submit both.
- Walk-in dialog: same place + conditional address.
- Client sessions / book calendar labels and masseur slot dialog: show place label; show client address for home visits.
- en + uk dictionary keys (labels, errors, a11y).

**How this serves the primary goal:** users can enter and read the address where they already book and manage sessions.

### 4. Notifications + close-out

- Extend booking payload + `templates.ts` so masseur `booking_created` / `booking_reminder` and client confirmation include place + address for home visits (same channels as today).
- Keep phone-free email guards; address is intentional PII on those channels per spec.
- E2E: book home visit with address; masseur (or client session) sees it. Smoke list update only if needed for CI coverage.
- Link #298 from PR/issue comments if not already.

**How this serves the primary goal:** masseur learns the address without opening the app only.

## Suggested order

1 → 2 → 3 → 4 (DB/API before UI; notifications after payloads exist).

## Out of scope

Travel buffer (#298), travel cost / prices (BR-012), service area, edit-after-create, address book, admin address lists, Cache Components.
