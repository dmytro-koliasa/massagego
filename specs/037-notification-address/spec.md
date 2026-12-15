---
grilled: true
issue: 392
---
# Home-visit address in notifications

## Problem
Exact home addresses are copied into notification text and queue payloads. Minimize exposure while preserving authorized access to session details.

## Existing agreed rules
- Session participants access the exact address through the authorized session card, subject to the role, status, deletion and timing rules agreed in #375.
- Each linked booking notification can open its session card after authentication; the address must not appear in the URL.
- Existing emails and Telegram messages cannot be recalled.

## Agreed decisions
- Remove the exact home address from all email, Telegram, and in-app notifications for both participants. The authorized session card remains the place to view it.

- Remove exact home addresses from existing queued messages, retries and stored in-app notifications. Previously delivered email and Telegram messages cannot be recalled.

- Notification messages include the selected cancellation reason but exclude free-text details; authorized session details may display the free text.

- Remove all free-text cancellation reasons from existing queued messages and stored in-app notifications. Retain the session record subject to existing access and retention rules.

- Email and Telegram messages include the event, date and time with timezone, the other participant's name, massage type, selected cancellation reason when applicable, and a session-card link.

- In-app booking notifications use the same permitted fields as email and Telegram.

- Replace legacy inbox text that cannot be reliably sanitized with a neutral event message; preserve notification timestamp, read state, and any available safe link.

- Never send an existing queued message that cannot be safely parsed and sanitized. Mark delivery unsuccessful without logging its contents or personal data.

- Sanitize stored outbox payloads in all delivery states, including sent and failed; retain delivery history without home addresses or free-text cancellation reasons.

- Provide a reviewable cleanup command with a count-only preview and explicit apply; production execution requires separate approval. Hide sensitive content at read and send boundaries even before cleanup.

## Verification
- Cover both locales, both roles and channels, booking, reminders and cancellations, and access after cancellation, blocking and deletion using synthetic fixtures.

## Constraints
No changes to the database schema or deployment without owner approval. Preserve portal isolation, privacy barriers, and safe logs. Test with synthetic data.
