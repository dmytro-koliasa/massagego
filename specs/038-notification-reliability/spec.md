---
grilled: true
issue: 374
---
# Reliable booking notifications

## Problem
Due reminders can be missed behind ineligible candidates. Queued confirmations and reminders may become stale. Booking response currently waits for notification processing, and a failure between booking and enqueue may lose the event.

## Existing constraints
- Respect #375 session links, authorization and cancellation behavior, and #392 privacy rules for all notification channels and queued payloads.
- Preserve separate portal sessions, channel preferences and existing delivery safeguards.
- No production migration, deployment or new database architecture without owner approval.

## Agreed decisions
- Retain the current rule: a booking created inside its configured reminder window does not receive a separate reminder.

- Before delivery, verify the session is still confirmed and has not started; suppress stale confirmations and reminders. Cancellation notifications remain deliverable.

- Do not retry an ambiguous delivery result automatically; retain it for verification. Retry only a confirmed non-delivery according to the established backoff and retry limits.

- Return successful booking confirmation immediately after the booking is saved. A temporary notification outage must not cancel the booking or require the client to book again.

- Create the booking and its notification jobs atomically in one database transaction. Roll back both if durable job creation fails; provider outages after commit do not cancel the booking.

- Re-evaluate current channel preferences immediately before delivery; preserve existing rules requiring at least one enabled channel for critical events.

- If a channel is enabled after event creation but before expiry, deliver the still-current event on that channel if it has not already been delivered there.

- Add database-enforced uniqueness for an event, recipient, and delivery channel using an approved migration. Check existing records for duplicates; do not delete them automatically.

- Check eligibility immediately before provider handoff. A message already handed off cannot reliably be recalled; send a separate cancellation notification if the booking is then cancelled.

- Select only eligible reminders ordered by nearest session with a stable tie-breaker. Process multiple bounded batches per run until work or the run-time budget is exhausted; resume later if necessary.

- Preserve the 24-hour maximum delivery age, including for newly enabled channels. Confirmations and reminders expire sooner when the session is cancelled or starts.

- Do not deliver queued messages to blocked or deleted recipients. Apply existing privacy and cancellation rules to the other participant.

## Implementation and verification
- Verify due-reminder fairness, stale-event suppression, atomic booking and job creation, duplicate protection, both roles and channels, provider outcomes, and session links with synthetic fixtures.
- Preserve prior privacy and access rules. Run production migration only with separate approval.
