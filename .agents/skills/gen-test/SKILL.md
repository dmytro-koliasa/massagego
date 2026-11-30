---
name: gen-test
description: >-
  Write or extend tests for massage-app using the correct layer: Vitest unit,
  Vitest integration, or Playwright e2e. Use when the user asks to add tests,
  cover a bug with a regression test, generate unit/integration/e2e coverage,
  or decide where a new test belongs.
disable-model-invocation: true
---

# Gen Test (massage-app)

Three test layers. Pick the **lowest** layer that can prove the behavior.

| Layer | Path | Runner | When |
|-------|------|--------|------|
| Unit | `tests/unit/**/*.test.ts` | `npm run test:unit` | Pure logic, schemas, helpers, route helpers without real DB |
| Integration | `tests/integration/**/*.test.ts` | `npm run test:integration` | Prisma/DB, auth JWT flows, races, retention, outbox |
| E2E | `e2e/**/*.spec.ts` | `npm run test:e2e` | Full browser flows (login, booking UI, admin) |

Alias `@/` → `src/`. `server-only` is shimmed via `tests/shims/server-only.ts`.

## Decision guide

1. **Zod / pure function / policy / date math** → unit  
2. **Needs PostgreSQL or real Prisma writes** → integration  
3. **Needs real UI / multi-page auth / calendar clicks** → e2e  
4. Prefer unit + integration over e2e when both can prove the bug.

## Commands

```bash
npm run test:unit
npm run test:integration
npm run test
npm run test:e2e
npm run test:e2e:install   # first time / CI machine
```

Focused Vitest:

```bash
npx vitest run --config vitest.config.ts tests/unit/<file>.test.ts
npx vitest run --config vitest.integration.config.ts tests/integration/<file>.test.ts
```

Focused Playwright:

```bash
npx playwright test e2e/<file>.spec.ts
```

## Conventions

### Unit

- File: `tests/unit/<topic>.test.ts`
- Import from `vitest`: `describe`, `expect`, `it` (and `vi` when mocking)
- Mirror nearby tests (see `tests/unit/booking-create-schema.test.ts`)
- Import app code with `@/...`
- No real DB; keep tests fast and deterministic

### Integration

- File: `tests/integration/<topic>.test.ts`
- Config sets `fileParallelism: false` (shared DB)
- Default test DB: `TEST_DATABASE_URL` or  
  `postgresql://massage:massage@localhost:5432/massage_test?schema=public`
- Prepare DB when needed: `npm run db:migrate:test` / `npm run db:test:prepare`
- Reuse `tests/integration/fixtures.ts` (`completeClientData`, `completeMasseurData`, `slotInsideBookingWindow`)
- Prefer unique emails/phones per test to avoid collisions
- Do not point integration tests at the personal/dev DB if a test DB is available

### E2E (Playwright)

- File: `e2e/<flow>.spec.ts`
- Reuse helpers under `e2e/helpers/` (`client-auth`, `masseur-auth`, `admin-auth`, fixture ensurers)
- Match bilingual UI with regexes like `/Sign in|Увійти/i` (existing style)
- Config starts `next dev` on `E2E_PORT` (default `3001`), `EMAIL_PROVIDER=log`
- Prefer test DB via Playwright env; do not trash local user data

## Workflow

1. Ask (or infer) which layer; default to the lowest sufficient layer.
2. Read one neighboring test + any helper/fixture you will reuse.
3. Write the failing test first when fixing a bug or adding behavior.
4. Run the focused command until green.
5. Run the matching suite (`test:unit` / `test:integration` / `test:e2e`) before claiming done for that layer.

## Rules

- Do not edit `.env` secrets or lockfiles for test generation.
- Do not skip failing tests to “make CI green” without user approval.
- Do not add a heavy e2e when a unit/integration test already proves the contract.
- Keep test data obviously fake (`@test.local`, reserved test phones).

## Checklist

- [ ] Correct folder and naming (`*.test.ts` vs `*.spec.ts`)
- [ ] Reused fixtures/helpers where they exist
- [ ] Focused run passes
- [ ] Layer suite run when the change is non-trivial
