# Tasks: Single display name (#315)

Order follows [plan.md](plan.md). Tick only when the slice’s verification passes. Implementation starts only after the owner approves this plan.

## Slices

- [x] 0. Discovery freeze — person `nameEn`/`nameUk` inventory; confirm `NAME_MAX` + profile/register routes
- [x] 1. `displayPersonName` (or equivalent) + SQL backfill migration + listing/catalog use `name` + unit tests for backfill/listing
- [x] 2. Zod/API write = `name` only; reject En/Uk; integration tests
- [x] 3. UI (masseur/client general info, header, catalog, booking, reviews, admin, notifications, SEO) + i18n cleanup + e2e one-field name
- [x] 4. Business docs update + follow-up noted for echo/column drop + final grep sweep

## Acceptance (from spec)

- [x] Profile UI: one name field; no language tabs for name
- [x] No product path requires/displays UK+EN person name pair
- [x] Writes → `User.name` only; En/Uk on write → 400; listing/completeness use `name`
- [x] Backfill per Decision 3 applied (migration SQL)
- [x] Unit / integration / e2e cover Decision 7
- [x] Follow-up for drop echo + columns tracked (data-model-changes.md)
- [ ] lint / typecheck / knip / CI green (verify on PR)

## Follow-up (#323)

- [x] Remove `nameEn`/`nameUk` echo from client and masseur profile GET/PATCH
- [x] Drop person `User.nameEn`/`User.nameUk` (migration `20261210160000_drop_user_person_name_en_uk`); `canonicalizePersonName` removed (backfill lives in the #315 migration SQL)

## Deviations

_(fill during implementation)_
