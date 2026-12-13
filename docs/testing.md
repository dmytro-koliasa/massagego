# Testing

Local setup for **unit**, **integration**, and **E2E** tests. Continuous integration runs lint, TypeScript, production build, unit + integration, and a **named Playwright smoke set** on GitHub Actions (see below). The full `e2e/` suite stays local-oriented.

## Prerequisites

- Docker Postgres: `npm run db:up`
- Node deps: `npm install`
- Playwright browser (once): `npm run test:e2e:install`

## Databases

| Database | Purpose |
|---|---|
| `massage` | Local development (`DATABASE_URL`) |
| `massage_test` | Integration + E2E (`TEST_DATABASE_URL`) |

On a **new** Postgres volume, `docker/postgres/init/01-create-test-db.sql` creates `massage_test`.

On an **existing** volume (already had data before this change):

```bash
npm run db:test:prepare
```

That creates `massage_test` if needed and runs `prisma migrate deploy` against it.

Default URL:

```text
postgresql://massage:massage@localhost:5432/massage_test?schema=public
```

Optional in `.env` (not committed):

```env
TEST_DATABASE_URL="postgresql://massage:massage@localhost:5432/massage_test?schema=public"
```

## Commands

| Script | What it runs |
|---|---|
| `npm run test:unit` | Vitest unit tests in `tests/unit/` (no DB) |
| `npm run test:integration` | Vitest integration tests in `tests/integration/` (needs `TEST_DATABASE_URL`) |
| `npm test` | Unit then integration |
| `npm run typecheck` | `next typegen` then `tsc --noEmit` (needs generated `.next/types` for `LayoutProps` etc.) |
| `npm run knip` | Unused files/dependencies (Knip; see `knip.json`, #110). Unused exports/types are off for now — tighten later. |
| `npm run build` | Local production build (`prisma generate` + `next build`; **does not** migrate — see #112) |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` (explicit; never part of `build`) |
| `npm run cron:*` | Local cron helpers — require `CRON_SECRET` (#116); see [ops/cron.md](ops/cron.md) |

Related ops notes: [client IP trust](ops/client-ip.md), [cron](ops/cron.md), [email local](ops/email-local.md).
| `npm run test:e2e` | Playwright specs in `e2e/` |
| `npm run test:perf:ci` | Lighthouse CI on `/` + `/en` (needs production `.next`; warn-only LCP/CLS — #242) |
| `npm run db:test:prepare` | Create/migrate `massage_test` |
| `npm run db:migrate:test` | Migrate `massage_test` only |

The Vitest scripts run through `scripts/vitest.mjs`. On Windows, Vitest 4 finds no tests when the path starts with a lowercase drive letter (`d:\…`; [vitest#9507](https://github.com/vitest-dev/vitest/issues/9507)), so the script starts Vitest from the same folder with an uppercase letter. Use the npm scripts, not `npx vitest` directly, or open the project as `D:\…`. Remove the script when #9507 is fixed.

Without `TEST_DATABASE_URL`, integration suites that need Postgres are **skipped** (exit stays green for unit-only).

With `TEST_DATABASE_URL` set (or after `db:test:prepare` you export it), integration runs against `massage_test` only — never against the dev `massage` DB.

### Suggested local flow

```bash
npm run db:up
npm run db:test:prepare
set TEST_DATABASE_URL=postgresql://massage:massage@localhost:5432/massage_test?schema=public
npm test
npm run test:e2e:install
npm run test:e2e
```

On PowerShell use `$env:TEST_DATABASE_URL="..."`.

## Continuous integration (P-6)

Workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

| | |
|---|---|
| Triggers | `pull_request` (all branches), and by hand (`workflow_dispatch`, Actions tab). Not on `push` to `master`: the pull request run already checks the merge (#260) |
| Runner | Free `ubuntu-latest` |
| Database | Postgres 16 service container → `massage_test` (only on jobs that need it) |
| Parallel jobs (#296) | `Quality` (lint + knip), `Typecheck`, `Unit tests`, `Integration tests` (migrate + Vitest integration), `Production build` (Postgres + migrate — page data collection — then uploads `.next`), `E2E smoke` (downloads that artifact — no second build), `Lighthouse (public)` (#242; same `.next` artifact) |
| Rollup | Job `CI` succeeds only when every required job above succeeded |
| Not in CI by default | Full `e2e/` suite (run locally or via Actions `workflow_dispatch` with `e2e_suite=full`), paid runners, Firefox/WebKit, Blob token, Vitest unit shards (not worth it while the suite is small) |

Dummy `AUTH_SECRET` / `EMAIL_PROVIDER=log` are set workflow-wide. `e2e-smoke` sets `AUTH_URL` / `BASE_URL` to `http://127.0.0.1:3001` (Playwright `webServer`). It does **not** set `BLOB_READ_WRITE_TOKEN` (gallery uses local disk uploads). Isolated CI-only `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` are set for `massage_test` admin upserts (not production accounts). Build still does **not** migrate (#112).

### CI E2E (`e2e-smoke`)

Pull requests run the **smoke** list (home, legal, logins, booking happy path, public masseur card, security headers, skip-link, error pages). The app is a production `next build` (from the `Production build` job) + `next start` so workers can run in parallel (#208 AD-4).

```bash
npm run test:e2e:smoke
```

Full suite (local, or Actions → Run workflow → `e2e_suite=full`):

```bash
npm run test:e2e
```

Local smoke still defaults to `next dev` unless you set `E2E_SERVER=start` after a build.

### CI Lighthouse (`lighthouse` / #242)

Measures lab **LCP** and **CLS** on public home `/en` against the production build (`next start` on port 3002). Config: [`.lighthouserc.cjs`](../.lighthouserc.cjs). Dev dependency: `@lhci/cli` 0.14 (Node 20, same as the Production build artifact).

```bash
npm run build
npm run test:perf:ci
```

`npm run test:perf:ci` runs `scripts/run-lighthouse-ci.mjs` (starts `next start`, health-checks `/en`, then `lhci autorun`). Unprefixed uk home `/` is **not** in v1: headless Chrome/LHCI and Node `fetch` hit a redirect loop there (Playwright still loads `/` in e2e). Re-add `/` after that loop is fixed.

Assertions are **warn-only** for now (LCP ≤ 8 s, CLS ≤ 0.1, median of 3 runs): warnings print in the job log and reports upload as the `lighthouse-reports` artifact, but they do not fail the job. Flip `warn` → `error` in `.lighthouserc.cjs` after GHA baselines look stable.

## Accessibility (axe / #208)

- Dev dependency: `@axe-core/playwright` (not shipped to the client bundle).
- Helper: `e2e/helpers/axe.ts` — WCAG 2.x A/AA tags; waits for `.animate-fade-up` paint stability; writes sanitized JSON under `docs/quality/` (rule ids + CSS targets only; no HTML/PII).
- Spec: `e2e/a11y-axe-208.spec.ts` — fails on **serious/critical** violations only. Public describe stays parallel; authenticated describe is **serial** to avoid local Postgres connection storms under many workers. Automated scans do **not** prove full WCAG conformance.
- Keyboard matrix: `e2e/a11y-keyboard-208.spec.ts` (Tab/Enter, locale, theme, ConfirmDialog focus + Escape); complements `e2e/confirm-dialog-escape.spec.ts`.
- Screen reader tree: `e2e/a11y-screen-reader-243.spec.ts` checks the accessibility tree of the main pages in both languages without a person (#243); what it covers and the known findings are in [quality/screen-reader-243.md](quality/screen-reader-243.md).
- Prefer production `next build` + `next start` with Playwright `reuseExistingServer` for evidence runs.

## E2E (Playwright)

- Config: `playwright.config.ts`
- Starts the app on port **3001** via `webServer` (or reuses an already running server when not in CI): `next dev --webpack` locally; `next start` when `E2E_SERVER=start` (CI)
- CI uses **2** Playwright workers; local uses Playwright’s CPU default
- Uses `TEST_DATABASE_URL` as `DATABASE_URL` for the app process when set
- Forces `EMAIL_PROVIDER=log` in the Playwright `webServer` so booking notifications do not hit Resend
- Smoke / public specs:
  - home brand visible (`e2e/home.spec.ts`)
  - `/admin/login` heading + form fields (`e2e/admin-login.spec.ts`)
  - `/client/login` and `/masseur/login` headings + form fields
  - `/privacy` and `/terms` headings (`e2e/legal.spec.ts`)
- Auth success:
  - admin bootstrap login → `/admin` users list (`e2e/admin-login.spec.ts`; needs `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`; upserts admin on `massage_test` via `e2e/helpers/ensure-admin.ts`)
  - client credentials login → `/client` (`e2e/client-login-success.spec.ts`)
  - new client registers and reaches the client shell (`e2e/client-register.spec.ts`)
  - client deletes the account and cannot sign in again (`e2e/client-delete-account.spec.ts`)
  - catalog city filter survives login and the legacy `/client` URL rewrites to the dashboard (`e2e/client-catalog-url.spec.ts`)
  - admin block client → status Blocked → client sign-in shows blocked toast (`e2e/admin-block-client.spec.ts`; target via `e2e/helpers/ensure-block-target.ts`; admin login helper `e2e/helpers/admin-auth.ts`)
  - admin unblock client (suite `unblock` seeds blocked) → Active → client sign-in reaches `/client` (`e2e/admin-unblock-client.spec.ts`)
  - admin resolve open complaint → toast + Resolved filter (`e2e/admin-resolve-complaint.spec.ts`; seed `e2e/helpers/ensure-open-complaint.ts`)
  - admin dismiss open complaint → toast + Dismissed filter (`e2e/admin-dismiss-complaint.spec.ts`)
- Booking happy path:
  - seed client + listed masseur + one free slot (`e2e/helpers/ensure-booking-fixture.ts`) → client login → `/client/masseur/{slug}` → select slot → Request booking → success toast (`e2e/booking-happy-path.spec.ts`)
  - same fixture → book → click own slot → cancel reason → success toast (`e2e/booking-cancel.spec.ts`)
  - suite `cutoff` seeds a booking already inside cancel cutoff → click own slot → no dialog, toast with masseur phone (`e2e/booking-cancel-cutoff.spec.ts`)
  - suite `thai` seeds two consecutive Thai bookings → cancel one → neighbour hint toast (`e2e/booking-thai-neighbour.spec.ts`)
  - suite `thaiCutoff` seeds cancellable Thai hour + neighbour past cutoff → cancel → phone toast (`e2e/booking-thai-neighbour-cutoff.spec.ts`)
  - suite `masseurResolve` seeds confirmed booking → masseur login → booked slot → Make available → success toast (`e2e/booking-masseur-resolve.spec.ts`)
  - suite `masseurUnavailable` → Make unavailable → success toast (`e2e/booking-masseur-resolve-unavailable.spec.ts`)
  - suite `masseurWalkIn` seeds free slot → Book for client → name/phone → Confirm → success toast (`e2e/booking-masseur-walk-in.spec.ts`)
  - suite `complaint` seeds confirmed booking → My sessions → Report → success toast (`e2e/client-complaint.spec.ts`)
  - suite `masseurReport` → booked slot → Report client → success toast (`e2e/booking-masseur-report.spec.ts`)
  - suite `slotUnavailable` → free slot Make unavailable → Save profile → slot gone (`e2e/booking-masseur-slot-unavailable.spec.ts`)
  - suite `sessionsCancel` → My sessions → Cancel booking → success toast (`e2e/client-sessions-cancel.spec.ts`)
  - masseur credentials login → `/masseur/dashboard` (`e2e/masseur-login-success.spec.ts`)
  - client forgot password → Send reset link → success toast (`e2e/client-password-reset.spec.ts`; `EMAIL_PROVIDER=log`)
  - masseur forgot password → Send reset link → success toast (`e2e/masseur-password-reset.spec.ts`; `EMAIL_PROVIDER=log`)
  - reset link → new password → sign in, client and masseur (`e2e/password-reset-confirm.spec.ts`; request-link specs stay the ones above)
  - masseur delete refused while a future booking exists, then delete after bulk cancel, sign-in fails (`e2e/masseur-delete-account.spec.ts`)
  - client review create, edit, masseur reply, client delete; guest page has no write form (`e2e/reviews.spec.ts`)
  - masseur register stays out of the client catalog until the email verify link is opened (`e2e/masseur-register-catalog.spec.ts`)
  - suite `inbox` → client book → masseur badge + `/masseur/notifications` row → click → `/masseur/dashboard` + unread cleared (`e2e/masseur-inbox-booking.spec.ts`)
  - suite `inboxDual` → one browser context: client book then masseur login (both portal cookies) → masseur badge + inbox row; bare `fetch` without `X-Portal` → `409 ambiguous_portal` (`e2e/masseur-inbox-dual-session.spec.ts`)
  - suite `bulkCancel` → masseur Cancel all upcoming → keep available → success toast + booked gone (`e2e/masseur-bulk-cancel.spec.ts`)
  - suite `slotDeepLink` → Recent cancellations row → slot details dialog + URL without `slot` (`e2e/masseur-slot-deeplink.spec.ts`)
  - suite `slotDeepLinkMissing` → Recent cancellations row → missing-hour toast, no dialog, URL without `slot` (`e2e/masseur-slot-deeplink-missing.spec.ts`)
  - suite `slotDeepLinkPulse` → Recent cancellations row → `.fc-event-deep-link-pulse` + slot details dialog (`e2e/masseur-slot-deeplink-pulse.spec.ts`)
- Public masseur card (#235):
  - suite `publicProfile` → guest opens `/masseur/{slug}` → card, blurred phone/address/calendar, Ukrainian title, canonical, `og:image` preview; phone and address absent from the HTML and the RSC payload; preview PNG 1200×630; "Book a masseur" and the nearest-time label fit a 390px width in both themes, then client sign-in with `next` → `/client/masseur/{slug}` with the same heading and the same nearest-time text (`e2e/masseur-public-profile.spec.ts`)
  - same suite → 404 (page and preview) when switched off, incomplete, blocked; sitemap lists it only while shown; `/masseur/login` keeps `noindex` (`e2e/masseur-public-profile.spec.ts`)
  - masseur switches the page on, copies the link (clipboard), reloads, switches off (`e2e/masseur-public-profile-switch.spec.ts`)
- Years of experience (#278): masseur sets 5, reloads, public card shows the label (`e2e/masseur-years-of-experience.spec.ts`)
- Accepts children (#279): masseur turns the checkbox on, reloads, public card shows the label (`e2e/masseur-accepts-children.spec.ts`)
- Place types and addresses (#282): masseur checks a place, adds a second address, saves once, reloads; the public card shows the place labels and not the streets, at 390px in both themes (`e2e/masseur-service-places.spec.ts`). A home-visit-only masseur with no address stays listed (`tests/integration/public-masseur-profile.test.ts`)
- Home-visit booking (#283): client chooses home visit, enters a street address, books; the address is stored and shown on the client sessions dialog (`e2e/booking-home-visit.spec.ts`). Integration covers reject-without-address / wrong place / happy create (`tests/integration/booking-place.test.ts`)
- Home-visit travel block (#298): dedicated fixture masseur with travel notes + min 2 hours; book UI shows call notice/note/min; single hour is refused; two consecutive hours succeed (`e2e/booking-home-visit-travel.spec.ts`). Integration rejects short/missing-type home visits (`tests/integration/home-visit-travel.test.ts`)
- Profession labels (#285): masseur checks a second profession, saves once, reloads; the public page shows both labels and the unverified note at 390px in both themes, and the signed-in client page shows both labels without that note (`e2e/masseur-profession-labels.spec.ts`)
  - suite `publicProfileA11y` → screen reader tree in both languages (`e2e/a11y-screen-reader-243.spec.ts`) and axe (`e2e/a11y-axe-208.spec.ts`)
  - unit: `tests/unit/reserved-slugs.test.ts`, `masseur-listing.test.ts`, `initials.test.ts`, `initials-preview.test.ts`, `masseur-metadata.test.ts`; integration: `tests/integration/public-masseur-profile.test.ts`, `public-profile-toggle.test.ts`, `reserved-slug-allocation.test.ts`
  - shared client login helper: `e2e/helpers/client-auth.ts`
  - shared masseur login helper: `e2e/helpers/masseur-auth.ts`
- `next.config.ts` sets `allowedDevOrigins` for `127.0.0.1` / `localhost` so Playwright can hydrate against the `webServer` host

`BASE_URL` overrides the default `http://127.0.0.1:3001`.  
`E2E_PORT` overrides the port used by `webServer`.

## Layout

```text
tests/unit/          # pure logic / helpers
tests/integration/   # API + database
e2e/                 # browser flows (Playwright)
```
