---
issue: 376
grilled: true
---

# Persistent booking result

## Goal

After a successful client booking, show a result based on server-confirmed sessions that can be reopened without submitting the booking again.

## Initial requirements

- Show all confirmed sessions, their date and time, time zone, location, and cancellation deadline.
- Provide navigation to each session, the client's sessions, and the masseur.
- Handle conflicts and uncertain outcomes without reporting false success.
- Protect client ownership and avoid exposing personal booking data in URLs or logs.
- Support Ukrainian and English, keyboard access, and mobile and desktop layouts.
- Reuse the existing confirmation behavior implemented for #372 and session details from #375.
- Open a separate result page with a durable link, accessible only to the owning client. Reloading it must never resubmit the booking.
- Navigate to the result automatically after confirmation; browser back and refresh must not resubmit the booking. Provide links to each session, the dashboard and the masseur profile.
- Make the original result discoverable from the client's booking history as well as by its link, including on another device.
- Place a separate booking-result history block near sessions in the client dashboard, including completed and cancelled bookings until retention removes them.
- Show the five most recent booking results initially, with a control to reveal more.
- Each history item shows booking creation date, masseur, number of hours, and current statuses, and opens the complete result.
- If there are no saved booking results, display an empty-state explanation that does not imply older sessions are absent; old sessions remain accessible individually.
- Display current available address and the currently applicable cancellation rule; clearly indicate when an address is unavailable.
- Display session times in the masseur's time zone and additionally in the client's device time zone when they differ.
- Prompt unauthenticated visitors to sign in; after sign-in enforce ownership on the server and show a neutral unavailable message for another client's result.
- Keep a client's result accessible if the masseur is blocked or deleted, while applying existing disclosure rules to the name and profile link and explaining unavailable information.
- Open individual session details for cancellation using the existing cancellation flow, then refresh the result status.
- On a result-loading network error, show a clear error and retry control; do not present unverified stale statuses as current.
- Add database-backed grouping for sessions created in one new booking; owner approves the necessary schema change and migration. Existing sessions remain accessible individually and are not retrospectively grouped.
- Show all sessions from the original booking with their current individual statuses, including cancelled sessions.
- If a session is removed under data-retention rules, indicate that its details are unavailable and continue displaying the remaining sessions.
- Once all sessions in a group are removed by retention, delete the result and remove it from history; its old link displays an unavailable result message. Do not retain unnecessary booking details.
- If a booking response is lost or the outcome is otherwise uncertain, explain that the outcome is unknown and direct the client to their sessions; never automatically resubmit the booking.

## Implementation constraints

- Persist group membership atomically with new bookings; do not infer groups for old bookings.
- Clean up group metadata once all its bookings have been removed; retain only enough non-personal membership information to indicate partially removed entries.
- Use the existing server-side session and booking authorization checks; never put addresses or other personal details into links.
- Cover multi-hour booking, cancellation, retention, ownership, error recovery and browser navigation with appropriate automated tests.
