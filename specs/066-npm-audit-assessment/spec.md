---
grilled: true
issue: 249
---

# Assess the remaining npm audit findings

## Problem

`npm audit` reports 9 findings (1 moderate, 8 high). `npm audit fix` without `--force` changes
nothing (`--dry-run` checked on 2026-12-23). Issue #249 asked to upgrade Vitest and to re-check the
`@vercel/blob` and Prisma findings when new releases appear. Exploitability was never assessed.

## State on 2026-12-23

| Package | Where it lives | Reaches users? | Fix |
|---|---|---|---|
| Vitest, `tinypool`, `@vitest/mocker` | tests | no | Not reported any more (Vitest 4.1.12) |
| `effect`, `@prisma/config`, `mysql2` under `prisma` | `prisma` CLI, a devDependency (migrate, generate) | no: never loaded by the running app | Prisma 8.0.1 (major, published 2026-12-22) |
| `zod` 4.1.11 under `@vercel/blob` → `@vercel/oidc` → `@vercel/cli-config` | upload code (`src/lib/uploads.ts`: `put`, `get`, `del`, `BlobNotFoundError`) | in the production bundle, but zod validates Vercel's own token and config files, not request input | `@vercel/blob` 3.0.1 (major, 2026-12-21) |
| `semver` | build tooling | no | none by `npm audit fix` |

Both majors require Node 22 or newer (`@vercel/blob` 3 needs Node 22; Prisma 8 needs
`^22.18 || ^24.11`). CI runs Node 20 in three jobs (`.github/workflows/ci.yml`). Prisma 8 also
changes database tooling, which needs the owner's approval (`AGENTS.md`).

## Decisions

1. No dependency changes in this task. The two major upgrades wait 1–2 weeks so the new releases settle (same stance as `brace-expansion` in #250) and move to a follow-up issue together with moving CI and the host to Node 22.
2. The exploitability assessment above is posted on #249; #249 is closed as Completed once the follow-up issue exists.

## Assumptions

- A-1: Documentation only; no code, lockfile or CI change. One PR with this spec, `Closes #249`.
- A-2: The follow-up issue is `P2`, titled "Upgrade @vercel/blob 3 and Prisma 8 together with Node 22 in CI", and carries the Node requirement and the owner-approval note.
- A-3: Re-run `npm audit` right before posting, so the table is current.
