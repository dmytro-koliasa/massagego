---
grilled: true
issue: 175
---

# Check booking constraints on a first non-local database

## Goal

Run the P-1 check (`npm run db:verify-constraints`) on a non-local PostgreSQL and record the
result, so we know the exclusion constraints and `btree_gist` work on a managed host (#175).

## Decisions

1. Target: a temporary free Neon project, created by the owner. It holds no user data; only the migrations were applied. It is not the production database.
2. The result is written in `docs/ops/pre-release.md`. The check must be repeated on the host chosen in #173 before real data, so #175 closes with that caveat and the open production part is tracked there.

## Result (2026-12-23)

- PostgreSQL 18.7 on Neon (free tier, eu-central-1), direct connection.
- `prisma migrate deploy`: all 45 migrations applied.
- `db:verify-constraints`: exit 0. `btree_gist`, `Booking_no_overlapping_active_slots` and `Booking_no_overlapping_active_client_slots` present; 0 overlapping pairs for masseurs and for clients; server timezone `GMT` (booking math uses each masseur's IANA zone).

## Assumptions

- A-1: Documentation only. No secret, connection string or host detail beyond the provider name goes into the repository.
- A-2: The connection string stays outside the repository and is removed after the check; the owner deletes the Neon project or rotates its password.
