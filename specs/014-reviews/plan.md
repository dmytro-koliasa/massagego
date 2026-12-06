# Plan: reviews, stage 1 (#284)

Implements [spec.md](spec.md) decisions 1–25 for public reviews and the masseur's reply. Stage 2 (private client tags) and stage 3 (moderation) are not in this plan.

Read `node_modules/next/dist/docs/` for route handlers before changing `src/app/api`. Copy the profile-write rate limit and the in-app inbox insert. Do not enqueue `NotificationOutbox`.

## What exists today

- No review models. `Complaint` is the report flow and stays that way.
- `InAppNotification.eventType` is the booking enum. The inbox renders the stored `title` and `body`. Email and Telegram go through `NotificationOutbox` only.
- Catalog order is `compareMasseurCatalogOrder` in `src/lib/masseur-catalog.ts`. Do not change it.
- The public page `src/app/(marketing)/masseur/[slug]/page.tsx` does not read the session. `getPublicMasseurProfile` must not gain `id`, phone, or email: `tests/integration/public-masseur-profile.test.ts` asserts the key list.
- Client booking page: `src/app/(portal)/client/masseur/[slug]/page.tsx` and `MasseurBookingView`.
- Dashboard block: `src/components/masseur-dashboard/public-profile-section.tsx`.
- Account deletion anonymises the user row and sets `Booking.clientName` to `deleted_user` (`src/lib/account-deletion.ts`, `src/lib/deleted-user.ts`).
- Profile writes use `enforceIpAccountRateLimit` with `RATE_LIMITS.profileWriteIp` and `profileWriteAccount`.
- Dates in a masseur's zone: `formatSlotDateTime` in `src/lib/calendar-time.ts`. Review dates use the same zone and `Intl`, for one instant rather than a slot range.

## Slices

### 1. Rules that do not touch the database

- `src/lib/reviews/score.ts`: nearest half (4.24 → 4, 4.25 → 4.5, 4.74 → 4.5, 4.75 → 5) and the one-decimal average.
- `src/lib/reviews/text.ts`: trim, drop control characters other than newline and tab, keep `<` and the word `script`, max 500. Empty review text is allowed. Reply text is required.
- `src/lib/reviews/keys.ts`: Escape cancels an open edit. Ctrl+Enter and Cmd+Enter save. Plain Enter does not.
- Unit tests for those three, plus a render of the public card with a review body `<script>alert(1)</script>` that asserts the markup has no executable tag and still shows the escaped text.

### 2. Rows, writes, inbox

- `MasseurReview` and `MasseurReviewReply` (one reply, `reviewId` unique). Stars are a check constraint 1–5. `listedAt` is `createdAt` on create and `editedAt` on edit, so the list can sort newest-first. The reply body is required text. Neither row stores phone or email.
- `authorName` is copied at write time from the person's preferred-locale name, never from email. Account deletion sets that stored name to `deleted_user` for reviews the client wrote and for replies the masseur wrote.
- The fourth review for the same client and masseur is rejected inside a transaction that takes `pg_advisory_xact_lock` on the pair first.
- Creating a review inserts one `InAppNotification` for the masseur (`review_received`) and does not write the outbox. Edit, delete, and reply do not notify.
- Routes under `src/app/api/client/reviews` and `src/app/api/masseur/reviews`. Client session for reviews, masseur session for replies. Rate-limit scopes `review-write:ip` and `review-write:account` use the profile-write windows. A guest gets 401 and no row.

### 3. Surfaces

- Catalog card and table: stars, one-decimal average, and count when there is at least one review. Nothing when there are none. Sort unchanged.
- Public page, client page, and the dashboard "Profile visibility" block share `ReviewSection`. Empty state is the heading plus "No reviews yet" / "Ще немає відгуків".
- The client form sits under the list while that client has fewer than three current reviews. Own rows edit in place. The pencil becomes Save (checkmark and the word) and Cancel. Delete asks in `ConfirmDialog`.
- "Reply" / "Відповісти" is text on the date line, dashboard only, and only when that review has no reply. The reply is indented under the review on every surface. There is no reply to a reply.
- New strings in both `en.ts` and `uk.ts`.
- Counsel line in `docs/ops/pre-release.md` next to the children label and the profession labels. It does not block the build.

## Out of scope

Private masseur tags about clients. Moderation. Email and Telegram for reviews. Sorting the catalog by stars. A separate reviews page.
