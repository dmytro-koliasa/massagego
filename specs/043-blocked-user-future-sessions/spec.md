---
issue: 396
grilled: true
---

# Future sessions when an account is blocked

## Problem

Under BR-021, blocking a client or masseur prevents access and new bookings but leaves existing future sessions in place. The other participant may still expect the visit to happen.

## Initial scope

- Before confirming a block, show the administrator the number of future sessions and the closest session with its time zone, including a clear empty state.
- Agree how each affected session is handled, who is responsible, applicable deadlines, permitted actions and behavior after unblocking.
- Notify the other participant neutrally, without disclosing the reason for the block or complaint details; align messages and reminders with actual session status.
- Handle concurrent cancellation, retries and auditability. Support Ukrainian and English.
- Preserve BR-021 unless the owner explicitly approves a change, including any automatic bulk cancellation.

## Decisions

- When a masseur is blocked, automatically cancel their future sessions and notify the affected clients neutrally. The owner approved changing BR-021 for this case.
- When a client is blocked, automatically cancel their future sessions and notify the affected masseurs neutrally. The owner approved changing BR-021 for this case.
- Unblocking does not restore cancelled sessions; clients can make a new booking if needed.
- The block confirmation shows the number of affected future sessions, the closest session's time and time zone, and a warning that all will be cancelled. When none exist, it states that explicitly.
- Cancel only sessions whose start time is strictly after the server's decision time. Sessions that have already started are left unchanged.
- On confirmation, the server re-evaluates and cancels all currently active future sessions, including newly created ones. Already cancelled sessions are not cancelled or notified again.
- Account blocking and cancellation of all affected sessions must succeed atomically. If any cancellation fails, neither the block nor any cancellation is applied; the administrator sees an error and can retry.
- Persist notification work with the successful block and cancellations. Delivery happens asynchronously with retries; delivery failure never reverses the block or cancellation.
- Notify the other participant that the session was cancelled without revealing the block or complaint details; offer a new booking where appropriate to the recipient's role.
- Suppress pending notifications and reminders that would misleadingly present a cancelled session as active; deliver the cancellation notice instead.
- Send cancellation notices only to the other participant, not to the blocked account. The blocked user can contact support for information.
- Show participants a neutral cancelled status without attributing cancellation to either participant or disclosing the block. Record the administrative action and connection to cancellations in the restricted audit log.
- On masseur block, also cancel future manually entered bookings without a client account. Show the administrator their count and explain that the site cannot notify those clients.
- The administrator contacts clients of manually entered bookings using available contact information and records the outcome for follow-up.
- Track each manual booking's contact outcome as needs contact, contacted, or contact failed; record the administrator and timestamp, without free-text conversation details.
- Keep failed manual-contact cases visible for follow-up and allow the administrator to retry and update the outcome.
- Show the manual booking's client name, phone, and session time only in the protected admin follow-up view; do not copy the phone into audit metadata.
- Retain an unresolved manual-contact case until the cancelled session's start time or at most 30 days after cancellation, whichever comes first. Once contacted, or once that deadline is reached, apply normal cancelled-booking cleanup; existing complaint and retention holds remain independent.
- The owner approved a database migration adding a follow-up record linked to the booking, with contact status, responsible administrator, update time and deadline. Do not duplicate client name or phone in that record; delete it with the booking.
- The owner also approved adding two neutral cancellation notification event types to the database enum, one for each recipient role.
- Provide a protected centralized admin list of manual-contact cases so they remain discoverable after leaving the blocked masseur's profile.
- Show failed and uncertain automatic cancellation deliveries in the same admin section, separately from manual-contact cases.
- If the other participant has no usable notification channel or has disabled relevant notices, create an administrator follow-up task for manual contact.
- For registered participants requiring manual contact, expose the name and available phone only in the protected admin section, without copying the phone into audit metadata.
- An in-app notice alone is not a sufficient external delivery channel; create a manual-contact task when no usable external channel exists, even if an in-app notice is present.
- Apply the same manual-contact statuses, administrator attribution, retry visibility, deadline and retention rules to registered participants as to manually entered bookings.
- Preserve the masseur's availability settings while blocked; after unblocking, future free times become available again subject to normal publication and availability rules. Cancelled sessions are not restored.
- When a client is blocked, return the cancelled future session times to the masseur's available schedule, subject to normal publication and availability rules.
- Surface permanently failed cancellation notifications to an administrator for follow-up. Delivery failure does not undo the block or cancellations.
- If delivery is ambiguous and may already have succeeded, do not retry automatically; surface the uncertain result to an administrator for review.
- If a reminder is already being delivered when blocking occurs, complete blocking and send a subsequent cancellation notice; a message already accepted by a provider cannot reliably be recalled. Suppress reminders not yet sent where possible.
