# Spec: localized 404 and error pages (#226)

## Goals

Show localized pages in both themes for unknown URLs and unexpected errors.

## Decision (owner, 2026-11-30)

Keep the portal header and footer around portal errors and a missing masseur profile; public errors use a standalone page.

## Design

| File (`src/app`) | Covers | Way out |
|---|---|---|
| `not-found.tsx` | unknown URLs | home |
| `(portal)/client/not-found.tsx` | `notFound()` for a masseur profile | catalog |
| `(portal)/error.tsx` | errors on portal pages | retry, the portal's start page |
| `error.tsx` | errors on public pages and in the group layouts | retry, home |
| `global-error.tsx` | errors in the root layout; reads locale and theme cookies | retry |

- Shared markup: `src/components/status-screen.tsx`, `error-screen.tsx`; text in `src/lib/i18n`.
- The thrown value is never rendered.

## Non-goals

Experimental `global-not-found.js`, error reporting service, changes to `src/proxy.ts` (signed-out visitors of a portal URL are still redirected to sign-in), header layout.

## Acceptance

- Unknown public and portal URLs return 404 with the new pages (`e2e/error-pages.spec.ts`: `en`/`uk`, light/dark, 390 and 1280 px, no serious axe violations).
- Error pages: unit tests for text and links; retry checked in a production build with temporary throwing pages that are not committed.
- Lint, Knip, typecheck, build, unit, integration and E2E pass.
