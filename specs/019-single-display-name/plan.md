# Plan: Single display name (#315)

Implements [spec.md](spec.md) decisions 1–7. City `nameEn`/`nameUk` untouched. Masseur content En/Uk pairs untouched.

## Primary goal

Every person in MassageGo has one editable display name; catalog, header, booking, reviews, mail, and admin show that same string — never a UK/EN name pair.

## What exists today

- Prisma `User.name` + `nameEn` + `nameUk` (`prisma/schema.prisma`); listing completeness uses En **or** Uk (`src/lib/masseur-listing.ts`).
- Profile Zod still writes En/Uk: `src/lib/validation/profile.ts` (client + masseur schemas).
- Catalog filters on En/Uk non-empty: `src/lib/masseur-catalog.ts` / `masseur-catalog-query.ts`.
- Locale-aware person name helpers: `src/lib/reviews/name.ts` (`storedPersonName`), `src/lib/notifications/outbox.ts` (`displayName`), `src/lib/seo/masseur-metadata.ts`, admin panels’ local `displayName`.
- Masseur UI dual field + tabs: `masseur-dashboard.tsx` + `profile-general-section.tsx` (`nameLocale` / CompactLangTabs).
- Client profile dual fields similarly under client profile components + PATCH routes.
- Review/public selects often `nameEn: true, nameUk: true` (pages + `public-masseur-profile.ts`).

## Allowed patterns (copy, don’t invent)

- Shared display helper pattern: extend/replace `storedPersonName` style in `src/lib/reviews/name.ts` → single `user.name` (keep deleted-user key behaviour).
- Profile Zod + route auth: mirror existing `src/lib/validation/profile.ts` + `src/app/api/**/profile/route.ts` guards; use `.strict()` / explicit forbidden keys for En/Uk on write.
- Listing gaps: same `gaps.push("name")` shape in `masseur-listing.ts`, predicate on `name`.
- Prisma data migration: SQL `UPDATE` in a migrate, or a one-shot script under `scripts/` invoked from migrate — prefer **SQL in migration** for deploy reliability (same as other backfills).
- Form `Input` from `src/components/form/input.tsx` for the single name field (44px).
- Tests: unit next to validation; integration next to profile routes; e2e on masseur/client general info (no name language tabs).

## Anti-patterns

- Do **not** branch person name on `preferredLocale` or UI locale.
- Do **not** touch `City.nameEn` / `City.nameUk` or city Zod in `validation/common.ts`.
- Do **not** drop DB columns in the MVP PR if echo is kept (follow-up slice).
- Do **not** invent a second canonical column.

## Slices

### 0. Discovery freeze (short)

- Grep `nameEn`/`nameUk` under `src/`, `tests/`, `e2e/`, `docs/business/` for **person** uses; list files to change vs city/content false positives.
- Confirm `NAME_MAX` and current profile PATCH paths (client + masseur + registration).

**How this serves the primary goal:** no missed dual-name surface.

### 1. Canonical helper + backfill migration

- Add (or repoint) `src/lib/person-name.ts` (or slim `storedPersonName`): `displayPersonName(user) => name.trim() || deleted key`; stop locale fallback.
- Prisma migration SQL: backfill `name` per Decision 3; optionally set `nameEn`/`nameUk` = `name` for echo consistency.
- Update listing + catalog “has name” filters to `name` non-empty.
- Unit: backfill priority pure function (extract rules for testability) + listing gap on `name`.

**How this serves the primary goal:** DB and shared reads already agree on one string before UI moves.

### 2. Write contract (Zod + APIs)

- Profile schemas: `name` only; reject `nameEn`/`nameUk` on write (400).
- Registration/auth payloads that create users: single `name`.
- PATCH handlers persist `name`; stop writing En/Uk (echo-on-read only if still selected in response mappers).
- Integration: PATCH with En/Uk → 400; PATCH `name` → row.name updated; completeness uses `name`.

**How this serves the primary goal:** clients cannot reintroduce dual-name via API.

### 3. Product UI + displays

- Masseur + client general info: one `Input` for name; remove name language tabs.
- Header, catalog cards, booking, reviews UI, admin tables: use shared helper / `name`.
- Notifications outbox + SEO title helpers: `name` only.
- i18n: drop dual-name-only keys; keep single-field labels in en+uk.
- E2E: one name field; save reflects in header (or catalog as applicable).

**How this serves the primary goal:** users only see and edit one name everywhere.

### 4. Docs + follow-up drop (thin)

- Docs: `docs/business/data-model-changes.md`, listing completeness in `implementation-plan.md` / `business-rules.md` — person name = `name`.
- Open/track follow-up (issue comment or tiny issue): remove response echo + drop `nameEn`/`nameUk` columns after one release.
- Grep sweep: no person dual-name writes left; city/content pairs remain.

**How this serves the primary goal:** docs match product; column cleanup is explicit, not forgotten.

## Suggested order

0 → 1 → 2 → 3 → 4 (helper/migration before API; API before UI; docs/follow-up last).

## Out of scope

City bilingual names · masseur description/travel En/Uk · auto-translate names · manual En≠Uk picker · Cache Components · paid services.
