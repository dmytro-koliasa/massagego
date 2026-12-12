# Tasks: Social profile links (#310)

Order follows [plan.md](plan.md). Tick only when the slice’s verification passes. Implementation starts only after the owner approves this plan.

## Slices

- [x] 0. `src/lib/social-links.ts` catalog + parse/serialize + Zod helpers + unit tests
- [x] 1. Prisma `User.socialLinks` migration + client/masseur profile GET/PATCH persist + integration tests (+ revalidate path unchanged/working)
- [x] 2. Square line-art icons + masseur/client profile edit UI + EN/UK copy
- [x] 3. Public locked icons/toast (no URLs/`<a>`) + signed-in client masseur links + masseur sees client links on booking/session + e2e
- [x] 4. data-model note + grep sweep for guest URL leaks

## Acceptance (from spec)

- [x] Masseur saves 0+ links; sees them on edit UI
- [x] Client saves 0+ links; sees them on edit UI
- [x] Signed-in views: safe external `<a>` with new tab + `rel`
- [x] Invalid URLs → localized errors
- [x] Public: icons + locked copy + toast; no raw URLs; no social `<a>` in HTML/RSC
- [x] Masseur save revalidates public card
- [x] EN + UK labels/help/locked/toast
- [x] Unit / integration / e2e cover Decision 11

## Deviations

_(fill during implementation)_
