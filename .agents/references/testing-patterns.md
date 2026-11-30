# Testing Patterns Reference (MassageGo)

> Adapted for MassageGo on 2026-11-30 from addyosmani/agent-skills (MIT, see `LICENSE`). Where this file and `AGENTS.md` or `specs/constitution.md` disagree, they win.

Patterns for Vitest and Playwright, illustrating the principles of the `test-driven-development` skill. Setup, databases and commands: `docs/testing.md`.

| Layer | Location | Command |
|---|---|---|
| Unit (no database) | `tests/unit/*.test.ts` | `npm run test:unit` |
| Integration (route handlers + `massage_test`) | `tests/integration/*.test.ts` | `npm run test:integration` |
| E2E | `e2e/*.spec.ts` | `npm run test:e2e` |

Prefer the lowest layer that proves the behaviour. Both Vitest configs run in the `node` environment.

## Table of Contents

- [Test Structure (Arrange-Act-Assert)](#test-structure-arrange-act-assert)
- [Test Naming Conventions](#test-naming-conventions)
- [Common Assertions](#common-assertions)
- [Mocking Patterns](#mocking-patterns)
- [React/Component Testing](#reactcomponent-testing)
- [API / Integration Testing](#api--integration-testing)
- [E2E Testing (Playwright)](#e2e-testing-playwright)
- [Test Anti-Patterns](#test-anti-patterns)

## Test Structure (Arrange-Act-Assert)

```typescript
import { describe, expect, it } from 'vitest';
import { redactForLog } from '@/lib/http/route-error';

describe('redactForLog', () => {
  it('replaces an email address', () => {
    // Arrange
    const text = 'user test@example.com failed';

    // Act
    const result = redactForLog(text);

    // Assert
    expect(result).toBe('user [email] failed');
  });
});
```

## Test Naming Conventions

```typescript
// Pattern: [unit] [expected behaviour] [condition]
// Add the GitHub issue number when the test pins an issue.
describe('booking cancel ownership (#204)', () => {
  it('refuses a client who does not own the booking', () => {});
  it('is idempotent when the booking is already cancelled', () => {});
});
```

## Common Assertions

```typescript
// Equality
expect(result).toBe(expected);           // Strict equality (===)
expect(result).toEqual(expected);        // Deep equality (objects/arrays)
expect(result).toStrictEqual(expected);  // Deep equality + type matching

// Truthiness
expect(result).toBeTruthy();
expect(result).toBeNull();
expect(result).toBeUndefined();

// Numbers and strings
expect(result).toBeGreaterThan(5);
expect(result).toMatch(/pattern/);
expect(result).toContain('substring');

// Arrays / objects
expect(array).toHaveLength(3);
expect(object).toHaveProperty('key', 'value');

// Errors
expect(() => fn()).toThrow('specific message');

// Async
await expect(asyncFn()).resolves.toBe(value);
await expect(asyncFn()).rejects.toThrow(Error);
```

## Mocking Patterns

### Mock Functions

```typescript
import { vi } from 'vitest';

const mockFn = vi.fn();
mockFn.mockResolvedValue({ ok: true });

expect(mockFn).toHaveBeenCalledWith('arg1');
expect(mockFn).toHaveBeenCalledTimes(1);
```

### Mock Modules

```typescript
// State shared with a hoisted mock
const session = vi.hoisted(() => ({ clientId: '' }));

vi.mock('@/lib/client-session.server', () => ({
  requireClientSession: async () => ({ ok: true, userId: session.clientId }),
}));

// Replace one export, keep the rest
vi.mock('@/lib/notifications/outbox', async () => ({
  ...(await vi.importActual<typeof import('@/lib/notifications/outbox')>(
    '@/lib/notifications/outbox',
  )),
  notifyClientCancelledBooking: async () => undefined,
}));
```

`server-only` is already aliased to a shim in both Vitest configs. Rate limits in integration tests: `tests/integration/mock-rate-limit.ts`.

### Mock at Boundaries Only

```
Mock these:                         Don't mock these:
├── Session lookup                  ├── Business rules
├── Email / Telegram / Blob         ├── Zod validation
├── Geocoding and other HTTP        ├── Date and timezone helpers
├── Database (unit tests only)      ├── Database (integration tests)
└── Time (when needed)              └── Pure functions
```

## React/Component Testing

The project has no component testing library (no Testing Library). Test pure logic with unit tests and UI behaviour with Playwright. Adding a library is a new dependency and needs approval.

## API / Integration Testing

Import the route handler and call it with a `Request`; there is no separate server or Supertest.

```typescript
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) process.env.DATABASE_URL = TEST_DATABASE_URL;

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb('POST /api/bookings/cancel', () => {
  let cancelBooking: typeof import('@/app/api/bookings/cancel/route').POST;

  beforeAll(async () => {
    // Import after DATABASE_URL points at the test database
    ({ POST: cancelBooking } = await import('@/app/api/bookings/cancel/route'));
    // create fixtures with unique emails and phones
  });

  afterAll(async () => {
    // delete what this suite created
  });

  it('refuses a non-owner', async () => {
    const response = await cancelBooking(
      new Request('http://localhost/api/bookings/cancel', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ /* fields from the Zod schema */ }),
      }),
    );

    expect(response.status).toBeGreaterThanOrEqual(400);
    // then assert the database row is unchanged
  });
});
```

Integration files run one at a time because they share the database. In a real test assert the exact status.

## E2E Testing (Playwright)

Use the helpers in `e2e/helpers/` for sign-in and fixtures. UI text may be `en` or `uk`.

```typescript
import { expect, test } from '@playwright/test';
import { signInAsClient } from './helpers/client-auth';
import { ensureBookingFixture } from './helpers/ensure-booking-fixture';

test('client sees the masseur page', async ({ page }) => {
  const fixture = await ensureBookingFixture('cancel');
  await signInAsClient(page, fixture.clientPhone, fixture.clientPassword);

  await page.goto(`/client/masseur/${fixture.masseurSlug}`);

  await expect(
    page.getByRole('heading', { level: 1, name: fixture.masseurName }),
  ).toBeVisible();
});
```

Each spec uses its own fixture suite so parallel tests do not share data.

## Test Anti-Patterns

| Anti-Pattern | Problem | Better Approach |
|---|---|---|
| Testing implementation details | Breaks on refactor | Test inputs/outputs |
| Snapshot everything | No one reviews snapshot diffs | Assert specific values |
| Shared mutable state | Tests pollute each other | Unique fixtures, cleanup per suite |
| Testing third-party code | Wastes time, not your bug | Mock the boundary |
| Skipping tests to pass CI | Hides real bugs | Fix or delete the test |
| Using `test.skip` permanently | Dead code | Remove or fix it |
| Overly broad assertions | Doesn't catch regressions | Be specific |
| Fixed sleeps in E2E | Flaky | Wait for a visible state |
| Running against the dev database | Destroys local data | Use `massage_test` |
