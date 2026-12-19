---
issue: 379
grilled: true
---

# Account management and access recovery

## Current state

- Clients sign in with a phone number, masseurs with email; masseurs may also use Google.
- Password reset sends a link to the account email, valid for one hour. An unverified email gets a reclaim link that verifies it and sets a new password.
- Blocked accounts get no reset link. The sign-in message says to contact support but gives no contact.
- The only published support contact is the email address on the About page.
- Nothing covers a lost mailbox or a changed phone number.

## Goal

Give both roles one place to see their sign-in method, contacts and verification status, and a clear route to help when access is lost.

## Initial scope

- Account section in each portal: sign-in method, contacts, verification status, applicable recovery actions only.
- A support route from the sign-in page that needs no session.
- Contact changes are not allowed without owner verification.
- Both roles, expired link, failed email delivery, return to sign-in; Ukrainian and English; phone and desktop.

## Decisions

- Support route: the sign-in pages of both roles and the blocked-account message link to the published support email (`mailto:massagego@gmail.com`). Requests are handled manually and are not stored in the application; no form, queue or new tables. Assumption: the mailbox is monitored.
- This task changes no phone or email: neither users, administrators nor support can replace a contact. A user who lost the mailbox or number is directed to support. Ownership verification and contact changes are a separate task.
- A signed-in user with a password has a button that sends a password link to the account email, reusing the existing reset flow, its expiry and rate limits; for an unverified email it is the link that verifies the address and sets a password. A failed send is shown to the user. Changing the password through the link ends all sessions, as today.
- Accounts that sign in only with Google have no password button; a note says sign-in and password are managed in Google.
- The account section is one shared component for both roles, placed on the existing profile pages next to account deletion. No new routes or menu items.
- When a reset attempt returns `invalid_token`, the form is replaced by a persistent message with "request a new link", "back to sign in" and the support link; the token is removed from the address bar.

## Assumptions (owner-approved)

- Contract: one new route, `POST /api/account/password-link`, with explicit `X-Portal` (client or masseur) and the existing portal session guard. It takes no address: the link always goes to the signed-in account's email. Blocked and deleted accounts are refused. No Prisma change, no migration, no new dependency.
- Rate limits: the existing password-reset IP and account limits. No email, phone or token in logs.
- The section shows: sign-in method (phone and password, email and password, Google), email with verification status and the existing resend action, phone with Telegram confirmation status. Admin accounts are out of scope.
- States: loading, load error with retry, send in progress (button disabled), sent, send failed, rate limited.
- i18n: all new text in `en` and `uk`; keyboard reachable; checked at about 390 px and 1280 px in both themes.
- Tests: integration tests for the new route (both roles, wrong portal, blocked, Google-only, unverified email, send failure, rate limit) and e2e for the expired link and the support link.

## Out of scope

- Changing phone or email, and ownership verification.
- In-app support requests.
