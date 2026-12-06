---
grilled: true
---

# Spec: reviews and ratings (#284)

Status: the owner accepted this spec on 2026-12-06. Stage 1 is in pull request #292. Stage 2 (private client tags) follows on the same task. Stage 3 (moderation) waits. The plan is [plan.md](plan.md).

## Goals

Any signed-in client can leave a public review of a masseur: stars from 1 to 5, required, and an optional text. No booking is required, because a visit may have happened outside the app. The review is about the masseur, not about one session. Anyone, including a visitor who is not signed in, can read the reviews. The average and the count appear on the catalog card, the public page `/masseur/<slug>` and the signed-in page `/client/masseur/<slug>`. The review list is on the masseur page.

A masseur can leave private tag-only feedback about a client. No stars and no free text. Ready-made tags only. Visible only to masseurs, and only on a booking card for a client who books with them. Not visible to the client or the public.

Negative behaviour (no-show, rudeness, spam) stays on the existing complaint flow (`Complaint`, admin moderation). It is not a review.

## Decisions

1. **Two models.** `MasseurReview` is public. `ClientFeedback` is private. Public queries never select the private model.
2. **Who may write a public review.** Any signed-in client, including one who has never booked in MassageGo. The server does not look for a booking. The review row belongs to the author and to the masseur. It does not belong to a booking, and deleting a booking does not delete the review. The text may talk about a visit. A guest who is not signed in can read reviews and cannot write one. A blocked or deleted account cannot write. Masseurs do not review masseurs from the masseur portal.
3. **What is public.** Stars, optional text, the average and the count. The average and the count are shown from the first review. The count is always next to the average, so one score is not mistaken for a large sample. There is no hidden threshold.
4. **How the average is drawn.** Five stars. Each star is empty, half full, or full. The drawing is the arithmetic mean rounded to the nearest half (4.24 draws as 4, 4.25 draws as 4.5, 4.74 draws as 4.5, 4.75 draws as 5). A single star is never filled to an arbitrary percentage. The number beside the stars stays the exact average, to one decimal. A review the client writes is still a whole star from 1 to 5. Half stars are only the drawing of the average.
5. **Edit and delete.** The author can change the stars and the text, and can delete the review, with no time limit, while the account exists. Deleting removes that review.
6. **What is not a review.** Complaints stay on `Complaint`. Client ratings are never public. Payments, a new localization library and routing changes are out of scope.
7. **Author.** The review stores the client's name at the time of writing, so the name does not depend on a booking row. Not anonymous, and not initials. Phone and email are never selected for a review. When the client deletes the account, the review stays, with its stars and text, and the stored name becomes the existing deleted-user label (`deleted_user` → "Deleted user" / "Видалений користувач").
8. **Abuse.** There is no daily product cap and no booking check. Creating, editing and deleting a review are rate-limited like profile writes: 30 times per 15 minutes per IP and 20 times per 15 minutes per account. The text is at most 500 characters. An empty text is allowed. Stars stay required.
9. **Language.** The review text is stored and shown as the client wrote it. MassageGo does not translate it. Interface labels stay in the English and Ukrainian dictionaries.
10. **Review row.** Each review shows, in order: a round initials avatar from the displayed name (never the client's photo), the name, the whole stars of that review, then the text. Under the text, in small type, one date and time. The clock is the masseur's profile time zone, the same clock as the booking, formatted in the interface language. `editedAt` stays empty until the author changes the review. The line shows `editedAt` with the word "edited" / "змінено" when it is set, and `createdAt` with no extra word otherwise.
11. **Where the masseur reads reviews.** On his public page `/masseur/<slug>`, and in the dashboard block where he edits that page ("Profile visibility" / "Видимість профілю"). There is no separate reviews page. The client page shows the same list.
12. **Reply placement.** The masseur can reply to a review. The reply is drawn in the same list, indented under that review, on the public page, the client page and in the dashboard block. It is not a separate column.
13. **What a reply contains.** One reply per review. Text only, no stars, from 1 to 500 characters after trimming. The masseur can edit or delete it with no time limit. The row shows the masseur's initials and name, the text, and the same small date line as a review. The reply is visible everywhere the review is visible.
14. **Plain text.** A review and a reply are plain text, not HTML and not Markdown. The server accepts a string, trims it, checks the length, and drops control characters other than newline and tab. It does not strip `<` or the word `script`: React renders the string as text, so a tag is shown as characters and does not run. The text is never passed to `dangerouslySetInnerHTML`, never turned into HTML, and URLs in it are not made into links. The same rule applies to both the review and the reply. A test renders a review that contains `<script>` and asserts the page source has no executable tag from that text.
15. **Notification.** When a review is created, the masseur gets one row in the existing in-app inbox. Email and Telegram are not sent. Editing, deleting, or replying does not create a notification.
16. **Catalog order.** The grid stays free-time first, then newer profiles. It is not sorted by stars or by the number of reviews. The rating on the card does not move the card.
17. **Legal.** A review and a reply are written by the users and shown as written. MassageGo does not check them beforehand. Before the site is public, counsel reviews that fact in the existing checklist (`docs/ops/pre-release.md`, #176), beside the children label and the profession labels. The checklist line does not block building the feature.
18. **Three current reviews.** One client has at most three current reviews of one masseur. Each can be edited or deleted on its own. After a deletion, that client may write again until there are three. The server rejects a fourth current review for the same pair and the client sees a toast: "You can leave at most three reviews of one masseur." / "Ви можете залишити щонайбільше три відгуки одному масажисту."
19. **Where the client writes.** The form is on `/client/masseur/<slug>`, under the list. A signed-in client sees it while they have fewer than three current reviews of that masseur. Each of their own rows has Edit and Delete. The public page has no form.
20. **Where the masseur writes a reply.** The reply field is only in the dashboard block "Profile visibility" / "Видимість профілю", indented under that review. The public page does not know who is signed in, so it has no reply field. A saved reply is shown there, on the public page, and on the client page.
21. **No reviews yet.** The catalog card shows nothing: no empty stars and no zero. The public page, the client page and the dashboard block show the heading and one line, "No reviews yet" / "Ще немає відгуків". A client who can still write sees the form under that line.
22. **List order.** Reviews are listed newest first. The date used for that order is the same small date on the row: `editedAt` when the review was edited, otherwise `createdAt`. An edit moves that review to the top. A reply stays under its review and does not change the order.
23. **How edit works.** On the client page, only the author's own review shows an Edit control and a Delete control. The public page shows neither. The masseur's reply uses the same edit controls in the dashboard "Profile visibility" block only. Edit is a button with a pencil icon and the accessible name "Edit" / "Редагувати". Delete is a trash button. Choosing Delete asks for confirmation in the existing confirm dialog, because the masseur's reply is removed with the review. Choosing Edit replaces that row's stars and text with the same fields as a new review, already filled. The pencil and the trash hide. In their place: a Save button with a checkmark icon and the word "Save" / "Зберегти", and a Cancel button, "Cancel" / "Скасувати". One row is edited at a time. Cancel, and Escape, restore the saved stars and text and make no request. Focus returns to the pencil. Save writes the edit, the row becomes text again, the small date becomes the edit time, and the review moves to the top. Enter inside the text field starts a new line. Ctrl+Enter saves, and Cmd+Enter does the same on a Mac. When the Save button itself is focused, Enter activates it. While the row is being edited, a short line under the field reads "Ctrl+Enter — save, Esc — cancel" / "Ctrl+Enter — зберегти, Esc — скасувати". The new-review form under the list is not a mode that closes: Escape does not clear it, and Ctrl+Enter saves it.
24. **No reply to a reply.** The thread stops at the masseur's one reply. A client does not answer that reply. Another client does not answer it either. The author adds something by editing their review. The masseur changes their reply by editing it.
25. **Reply control.** In the dashboard block "Profile visibility" / "Видимість профілю", a review that has no reply yet shows the word "Reply" / "Відповісти" on the same line as its small date. It looks like text. It is a button, so a keyboard user can tab to it and press Enter. The public page and the client page do not show it. Choosing it opens the reply field indented under that review, with the same Save and Cancel controls as editing. Once a reply exists, the word is gone. The masseur changes that reply with the pencil, and cannot write a second one.
26. **Client tags.** The ready-made tags are the three examples from the issue: "On time" / "Вчасно", "Polite" / "Ввічливий", and "Recommend" / "Рекомендую". No other tag, and no free text. They belong to the masseur and the client, not to one booking, and they show on each booking card for that client when the booking has a client account. A walk-in with no account has no tags. Another masseur does not see them. The client and the public page do not see them. An empty selection clears the tags.

## Assumptions

These follow from the decisions above and from the way the app already works. The plan will use them unless the owner corrects them.

- The three-review count is checked in one database transaction, so two open tabs cannot save a fourth. The same toast is shown.
- After a successful save, the list on that page shows the new row without asking the person to reload by hand.
- The star control is five whole stars, chosen like a radio group, by click or keyboard. Half stars are only the drawing of the average.
- New interface text is added to both `en.ts` and `uk.ts`.
- A removed check must fail a test: the fourth review, a guest who tries to write, plain text that contains `<script>`, the empty card, the newest-first order, Escape restoring a review without a save, Ctrl+Enter saving it, and the reply word shown only in the dashboard until a reply exists.

## Stages

The issue splits the work. Each stage is its own issue after this spec is accepted.

1. Client reviews of masseurs, including the masseur's reply: model, form, stars and count on the card and both masseur pages, the review list, and the indented reply.
2. Masseur tags about clients, on the booking card.
3. Moderation of reviews.
