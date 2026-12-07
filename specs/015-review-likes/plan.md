# Plan: likes on masseur reviews (#293)

Implements [spec.md](spec.md) decisions 1–11.

Read `node_modules/next/dist/docs/` for route handlers before changing `src/app/api`. Reuse profile-write rate-limit windows with scopes `review-like:ip` / `review-like:account`. Do not notify.

## What exists today

- `MasseurReview` / `MasseurReviewReply`, list DTOs in `src/lib/reviews/`, UI in `src/components/reviews/review-section.tsx`.
- Public page has no client session for writing reviews; client likes after guest sign-in land on `/client/masseur/<slug>`.
- Account deletion in `src/lib/account-deletion.ts`. Safe return URLs: `resolveSafePortalCallback` (path + search; hash may need a safe companion for scroll).
- Portal header `x-portal` via `requirePortalUser` / `portalRequestHeaders`.

## Slices

### 1. Model and server rules

- Like rows: one per user per review, one per user per reply. Unique constraints. Cascade when the review, reply, or liker user goes away.
- List queries return `likeCount` and `likedByMe` (false for guests) on each review and reply. Hidden reviews stay out of the list.
- Toggle route(s): signed-in client or masseur, not the author of that row, rate-limited. Response returns the new count and `likedByMe`.
- Account deletion deletes that user's like rows.

### 2. Surfaces and guest return

- Thumbs-up + count on every review and reply row. Author: non-interactive. Guest on public: pointer → remember intent → `/client/login` → return to `/client/masseur/<slug>#…` and apply the like once.
- Signed-in client / masseur: toggle in place, update from the API response.
- No likes on the catalog card. Strings in `en.ts` and `uk.ts`.

### 3. Tests

- Unit: author has no control; guest control present on public markup path; catalog unchanged.
- Integration: guest 401; author rejected; toggle on/off; liker account deletion drops count; pending intent after “login” applies once when allowed.

## Out of scope

Private tags, notifications, catalog like totals, changing i18n library or routing.
