---
grilled: true
issue: 377
---
# Upcoming client sessions

## Problem
Clients cannot quickly find their next appointment or browse future appointments without navigating the weekly calendar.

## Existing constraints
- Keep the weekly calendar and the authorized per-hour session details from #375.
- Respect role isolation, account state, session privacy, time zones and cancellation rules.
- Retain existing booking limits and do not change the database schema or architecture without approval.

## Agreed decisions
- Show each booked hour as its own list entry, with access to that session's existing details and actions.

- Show an ongoing session in the nearest-session block until it ends, labelled as ongoing; then advance to the next session.

- Beneath the nearest session show the next three sessions; offer an action to reveal the full list. Do not repeat the nearest entry.

- Place the upcoming-session block immediately beneath the client dashboard heading, before the profile information.

- Display each session in the masseur's time zone and additionally in the client device's time zone when different, consistent with session details.

- When there are no ongoing or future sessions, keep the block visible with an empty-state message and an action linking to the catalogue.

- Refresh after relevant dashboard actions, on returning to the tab and every minute; show a retryable error if refresh fails.

- Open the shared session-details card in a dialog over the dashboard from the nearest session and list entries.

- If a refresh fails after data was loaded, keep the prior list with a stale-data warning and retry action; the details dialog revalidates on open.

- Keep an existing confirmed session visible when the masseur profile is unavailable, applying existing deleted/blocked-user display and access rules.

## Verification
- Verify independent hourly sessions, ongoing and completed transitions, multiple masseurs, different time zones, and unavailable profiles.
- Verify loading, retry, stale refresh, focus, cancellation updates, both locales, keyboard use and mobile/desktop layouts.
- Keep client-only authorized session data and the existing calendar.
