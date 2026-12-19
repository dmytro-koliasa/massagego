---
grilled: true
issue: 380
---

# Own complaint history and statuses

## Problem

After sending a complaint about a user or a review, the reporter never learns what happened.
The admin can resolve, dismiss and reopen it (`ComplaintStatus`: `open`, `resolved`,
`dismissed`), but no user-facing API or page shows this.

## Requirements (from the issue)

- FR-1: After submitting, the reporter gets a case number and a link to the history.
- FR-2: A client or masseur sees only their own complaints: date, subject, understandable status,
  including closed, dismissed and reopened.
- FR-3: After a decision the reporter gets a neutral outcome message. `adminNote`, resolver and
  other users' complaints are never in the user API response.
- FR-4: A deleted review or an expired booking does not break the page. Retention and holds are
  respected.
- FR-5: Empty state; access checked for both portals; Ukrainian and English; phone and desktop.

## Current behaviour that constrains this

- `POST /api/complaints` returns the complaint `id`; `bookingId` and `reviewId` become null when
  the booking or review is deleted.
- Account deletion clears `body` and `adminNote` of closed complaints.

## Decisions

- D-1 (owner): the outcome is a fixed localized text per status (open: under review; resolved:
  reviewed; dismissed: declined). A reopened complaint shows "under review" again. No reply field,
  no schema change.
- D-2 (owner): history is a "My complaints" block on the existing dashboard pages
  (`/client/dashboard#complaints`, `/masseur/dashboard#complaints`), newest first, with
  "Show more". No new pages or menu items.
- D-3 (owner): each entry shows case number, date, status, category, type (user or review) and the
  other person's name ("Deleted user" for a deleted account). No complaint text, review text or
  session link.

## Assumptions (approved by owner, 2026-12-19)

- A-1: Case number is the last 8 characters of the complaint id, upper case. The admin complaint
  list shows the same number, so support can find a case.
- A-2: `GET /api/complaints` requires a signed-in client or masseur with explicit `X-Portal`,
  returns only complaints where `reporterId` is that user, 10 per page. The response holds only the
  D-3 fields.
- A-3: After submitting, the dialog shows the case number and a link to the history block instead
  of closing with a toast.
- A-4: Retention rules do not change. A complaint stays in the history until it is removed by the
  existing retention review (records older than 12 months).
- A-5: Blocked and deleted accounts cannot sign in, so they see no history.
- A-6: Loading, error with retry, and empty states. Dates use the viewer's timezone.
- A-7: No schema change, new dependency or new notification.

## Tests

- Integration: own-only access for both portals, missing or wrong `X-Portal`, no `adminNote` or
  `body` in the response, deleted review and expired booking, reopened status.
- E2E: submit, see the number, follow the link to the history.

## Limitation found during implementation

- The type (D-3) is not stored. When a closed complaint has lost both its booking and its review,
  the entry shows no type, except for a no-show, which can only be about a session.
