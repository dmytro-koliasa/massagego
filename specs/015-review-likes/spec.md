---
grilled: true
---

# Spec: likes on masseur reviews (#293)

Status: merged ([#293](https://github.com/dmytro-koliasa/massagego/issues/293)). The owner grilled and accepted this spec on 2026-12-07.

## Goals

A signed-in user can like a public review of a masseur, and can like that review's reply, unless it is their own text. Everyone who sees the row sees a thumbs-up and the count, including guests. Only a signed-in non-author can toggle the like. A guest who clicks the control is sent to client sign-in; after sign-in the like is applied and the page scrolls to that row.

## Decisions

1. **What is liked.** A like can sit on a public review (`MasseurReview`) or on that review's reply (`MasseurReviewReply`). Not on a booking. Not on private client tags (`ClientFeedback`).
2. **UI.** On every review row, and on every reply row when a reply exists, there is a thumbs-up glyph and the like count beside it. Everyone who can see the row sees that pair, including guests and the author of that text. The number is shown even when it is zero.
3. **Who may like.** Only a signed-in user who did not write that row. Both a client and a masseur may like on the surfaces where they see the list while logged in: the client page `/client/masseur/<slug>` and the masseur dashboard block "Profile visibility" / "Видимість профілю". The public page is for guests: they see the count; a click starts the sign-in return flow below.
4. **Author of that row.** The thumbs-up and the count stay on screen. They are not a control: no pointer cursor, click and keyboard do nothing. The glyph looks inactive (not “my like”).
5. **Guest on the public page.** The thumbs-up and the count stay on screen and look like a control (pointer cursor). A click (or keyboard activation) remembers that like intent (which review or reply), then sends the person to the standard client sign-in page (`/client/login`), with a safe return URL. After sign-in or registration through that page, they land on the signed-in client masseur page for the same profile (`/client/masseur/<slug>`), with a hash that scrolls to that review or reply (`#review-<id>` or `#reply-<id>`). The remembered like is applied once automatically if they are still allowed to like that row (not the author, row still visible). If the like cannot be applied, the scroll still happens and no error toast is required beyond a quiet no-op. The public page itself stays without a client session for writing likes (same boundary as writing a review).
6. **When the viewer can like.** The same thumbs-up and count are a real control. Pointer cursor. First click likes; second click removes the like (toggle). Active = this viewer has liked it; inactive = they have not. The server rejects a like from a guest, from a blocked or deleted account, and from the author of that row.
7. **Count for everyone.** Visibility of the number never depends on being signed in.
8. **Rate limits.** Like and unlike use the same windows as profile writes: 30 per 15 minutes per IP and 20 per 15 minutes per account, with separate scopes `review-like:ip` and `review-like:account`.
9. **Lifecycle.** A hidden review is gone from the public lists, so its likes are not shown. Deleting a review deletes its likes (and likes on its reply) with the row. When a liker deletes their account, their like rows are removed and the counts drop. Liker identity is never shown on the review; only the count matters.
10. **No notification.** A new like does not create an in-app inbox row, and does not send email or Telegram. The count on the row is the only feedback.
11. **Where the count shows.** Only on the review row and on the reply row. The catalog card and table do not show like counts.

## Assumptions

- One like per person per target. A unique constraint on `(userId, reviewId)` or `(userId, replyId)` enforces it. Toggle is create or delete that row.
- Dual-session browsers send `X-Portal`. Like routes use the shared portal gate (or an equivalent that knows client vs masseur) so the liker id is unambiguous.
- After a successful toggle, the client updates the count and `likedByMe` from the response. No full page reload.
- New chrome strings go in both `en.ts` and `uk.ts`. The control has an accessible name (Like / Unlike, and the count).
- A removed check must fail a test: guest write rejected; author cannot like own review or own reply; toggle removes the row; hidden review has no public likes; deleting the liker account drops the count; catalog card has no like count.

## Out of scope

Likes on private client tags, a separate “likes between masseurs” product, payments, changing the localization library or routing.
