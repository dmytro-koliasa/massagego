---
grilled: true
---

# Spec: Single display name (#315)

Status: owner grilled and accepted (2026-12-10). Plan next, then implementation. Issue: [#315](https://github.com/dmytro-koliasa/massagego/issues/315).

## Goals

Users (client, masseur; admin where names appear) have **one** display name field. Product surfaces stop collecting or requiring a UK+EN name pair. Catalog, header, booking, reviews, notifications, and admin read one canonical value.

## Current state (facts)

- Prisma `User`: `name` (legacy/nullable), `nameEn`, `nameUk`, plus `preferredLocale` (default `"en"`).
- Masseur dashboard “Загальна інформація” edits `nameEn` / `nameUk` via locale tabs (`CompactLangTabs` / `nameLocale`).
- Client profile and listing/completeness rules historically accept either `nameEn` or `nameUk`.
- City `nameEn` / `nameUk` is a **separate** model (canonical city labels) — **out of scope**.
- UI locale en/uk dictionaries remain; this feature is only about **person names**, not product i18n.

## Out of scope

- Replacing the en/uk UI dictionary system.
- City bilingual names.
- Translating user-entered names automatically.
- Changing how masseur **content** fields (description, travel notes, etc.) stay paired En/Uk.
- Manual per-user name picker when En≠Uk (backfill is automatic).

## Decisions

1. **Canonical name = free text in `User.name`.** Not tied to UI locale. One field in UX and write path. `preferredLocale` stays for product UI language only — it does not choose which name column to read/write.
2. **`nameEn` / `nameUk` leave product UX and write APIs** after migration. Columns may remain for one release (echo / deploy safety), then drop in a follow-up.
3. **Backfill into `name` (one-shot, no manual picker in MVP):**
   1. if `name` already non-empty → keep it;
   2. else if exactly one of `nameUk` / `nameEn` non-empty → use that;
   3. else if both non-empty and equal (trim) → use that string;
   4. else if both non-empty and different → use **`nameUk`**;
   5. else leave `name` null (incomplete profiles stay incomplete).
4. **API / surfaces (one product release):**
   - **Writes:** only `name`. Profile/update Zod **rejects** bodies that still send `nameEn` / `nameUk` (400). Backfill is a server-side script/migration, not that public schema.
   - **Reads:** product + APIs use `name` for display/completeness/listing.
   - **Same release (optional echo):** responses may still include `nameEn`/`nameUk` set equal to `name` for deploy safety.
   - **Follow-up:** remove echo fields and drop DB columns `nameEn`/`nameUk`. **Done in #323** (migration `20261210160000_drop_user_person_name_en_uk`).
5. **No script ↔ locale coupling.** `name` accepts any script / mixed text; validate trim + max length only (same order of magnitude as today’s name fields). Wrong alphabet is not an error.
6. **Full person-name scope.** Client + masseur profile and registration/auth, catalog, header, booking, reviews, notifications, admin name displays — all read/write **`name` only**. No portal exceptions. City `nameEn`/`nameUk` stay out of scope.
7. **Test hooks (must fail if dual-name returns):**
   - **Unit:** profile Zod accepts `name`; rejects `nameEn`/`nameUk` on write; listing/completeness uses `name`.
   - **Integration:** backfill priority (existing `name` wins; Uk over En when both differ); PATCH persists only `name`.
   - **E2E:** General info shows one name field (no UK/EN tabs for name); after save, name appears in header/catalog as appropriate.

## Contract (from decisions)

- **Prisma `User`:** `name` is canonical; person `nameEn`/`nameUk` columns dropped in #323.
- **Zod / profile APIs:** write schema = `name` (+ other profile fields); forbid En/Uk name keys.
- **Display helpers:** single resolver → `user.name` (no locale branch for person name).
- **Authority:** server enforces write rules; UI tabs for name removed.
- **i18n:** remove dual-name-only UI keys/tabs; en+uk chrome labels for the single field remain.
- **Tests:** see Decision 7.

## Acceptance criteria

- [x] Grill done; decisions recorded (`grilled: true`).
- [ ] Profile UI: one name field; no language tabs for name.
- [ ] No product path requires or displays a UK+EN name pair for people.
- [ ] Writes go to `User.name` only; listing/completeness use `name`; En/Uk on write → 400.
- [ ] Backfill migration executed per Decision 3.
- [ ] Unit / integration / e2e cover Decision 7.
- [ ] Follow-up tracked (or same plan phase) to drop echo + columns.

## Grill notes (skipped / covered)

- **Conflicts / double-submit:** normal profile PATCH idempotency; no booking-style 409 for name.
- **Timezones:** N/A.
- **Freshness:** existing profile refetch / revalidate patterns; no new cache policy.
- **PII / rate limits:** name already PII-in-profile; no new logging of tokens; no paid deps.
- **Custom lint/CI:** none required for MVP (optional follow-up: ban `nameEn` person reads).
- **Size:** one reviewable feature; column-drop may be a thin follow-up PR after echo window.
