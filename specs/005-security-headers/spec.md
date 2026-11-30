# Spec: HTTP security headers (#224)

## Goals

Send security headers on every application response without breaking existing behaviour.

## Decisions (owner, 2026-11-30)

- **CSP:** enforced, without nonces (`'unsafe-inline'` for scripts and styles). Rendering strategy unchanged. A nonce-based policy can follow later.
- **HSTS:** production builds only, one year, no `includeSubDomains` or `preload`. Revisit with the domain (#173).

## Design

- Headers defined in `src/lib/security-headers.ts`, applied to all paths by `headers()` in `next.config.ts` (covers public pages, portals and API; `src/proxy.ts` unchanged).
- Remote image hosts are listed once and used by both `images.remotePatterns` and CSP `img-src`.
- Development only: `'unsafe-eval'` and WebSocket connections for the dev server; no HSTS or `upgrade-insecure-requests`.

- Zod runs in `jitless` mode in the browser (`src/lib/validation/zod.ts`): its `new Function` probe is otherwise reported as a violation. Server validation is unchanged. `eval` stays forbidden.

## Non-goals

Nonces or Subresource Integrity, violation reporting endpoint, removing `X-Powered-By`, auth changes.

## Acceptance

- Headers present on public, portal and API responses, covered by tests.
- No CSP violations on public pages, sign-in, calendar, phone field and image crop, in `en` and `uk`.
- Lint, Knip, typecheck, build, unit, integration and E2E pass.

## Headers before the change

Local production build, 2026-11-30: none of the headers below on `/`, `/privacy`, `/client/login`, `/admin`, `/api/masseurs`, `/robots.txt`. Deployed responses not checked (deployment currently fails).
