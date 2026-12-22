---
grilled: true
issue: 385
---

# Add a confirmed session to the device calendar (.ics)

## Problem

A client or masseur who wants a session in their own calendar types it in by hand and may get
the time zone wrong.

## Current behaviour (read in code)

- No calendar export exists (no `text/calendar` / `VCALENDAR` in `src`).
- `GET /api/bookings/[id]` returns `getSessionDetails(id, viewer)` for a signed-in participant
  (`requirePortalUser`, the client or the masseur portal); unknown or foreign sessions give the
  same 404. Details include start, end, the masseur's `timeZone`, status, massage type, place,
  the client's address (visible to the client always, to the masseur only while the session is
  active), note and contact.
- Several hours booked together share `bookingGroupId`; the details card works per hour.
- Rescheduling (#387) cancels the old hours and creates new ones with a new `bookingGroupId`;
  cancellation sets `status = cancelled`.

## Requirements (from the issue)

- A participant has "Add to calendar" on a confirmed session. Start and end are right across
  time zones and daylight saving.
- For several hours it is clear what is exported. The event has a stable identifier for repeat
  export.
- By default no private contacts, home address, note or internal links with secrets. Access is
  checked for the participant.
- A cancelled booking cannot be exported as upcoming. Explain whether the copy updates on a
  move or cancel.
- Checked: import on compatible calendars, dates in different zones; en and uk, phone and
  desktop.

## Decisions

1. **A server route that returns an .ics file.** `GET /api/bookings/<id>/calendar.ics` for a signed-in participant (client or masseur, the same gate as the session details). `Content-Type: text/calendar; charset=utf-8`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`. The session card gets a plain download link. No external accounts or services, no schema change. A foreign or missing session gives the same 404.
2. **One event per unbroken run of hours of the group; no private data.** The title is "Massage: <other party>" (the masseur's name for the client, the client's name for the masseur). The description names the massage type and the kind of place in words ("at the masseur's place" / "home visit"), without any address. Hours of one group that are not adjacent give one event per run in the same file. Times carry the masseur's time zone (`TZID`) with a `VTIMEZONE`, so daylight saving is right. No phone, home address, note, workplace address or link with a secret goes into the file. The page shows what will be exported before the download ("Whole session: 10:00-12:00").
3. **A stable event id; a one-time copy that does not update itself.** `UID = <groupId>-<run number>@massagego` (for a booking without a group, its id), so a repeat download updates the same event instead of adding a duplicate. `DTSTAMP` and `SEQUENCE` follow the booking's last change. Only a confirmed future session can be exported; a cancelled or past one has no link and a direct request answers 409. A note under the link is always visible: the calendar copy is not updated by itself; after a move or a cancellation update or delete the event. A moved session has a new group and a new `UID`, so the old event stays until the person removes it (said in the note). No subscription and no invitation emails.
4. **A link in the session card for both roles; three test layers; no new dependency.** The link "Add to calendar" is in the card of a confirmed future session (the client page and the masseur dialog share the card), with what goes into the file and the note about updates. Unit: the file builder (escaping, 75-octet folding, CRLF, `UID`, `TZID` and `VTIMEZONE`, two runs, daylight-saving edges, no phone, address or note). Integration: the route (participant gets the file and headers; foreign and missing give the same 404; the masseur gets the client's name; cancelled and past give 409; the same `UID` on repeat). E2E: the link for client and masseur, the download is `text/calendar`, en and uk, phone and desktop, no link on a cancelled session. Importing into real calendars (Apple, Google, Outlook) cannot be automated here and is checked by the owner by hand. The builder is our own code (about 80 lines), not a library.

## Assumptions

- A-1: No schema or migration change; the only new route is `GET /api/bookings/<id>/calendar.ics`.
- A-2: Client and masseur portals; the route uses `requirePortalUser`, `withSafeRoute("GET /api/bookings/[id]/calendar.ics", ...)` and the operation name in the allow-list of `route-error.ts`; nothing private in logs.
- A-2b: A plain download link cannot send the `X-Portal` header, so the link carries `?portal=client|masseur`, which `requirePortalUser` accepts as an explicit hint (membership is still checked in the database), so a browser signed in to both portals does not get an ambiguous answer.
- A-3: The masseur sees the client's name in the title as on the card; a deleted or blocked other party gets the neutral label already used for it.
- A-4: Strings in `en` and `uk`; 44px target and visible focus; the file name is `massage-session.ics` (no personal data in it).
- A-5: Event length is the sum of the run's hours; the time zone is the masseur's, as on the card.
- A-6: A masseur walk-in booking (no client account) can be exported by the masseur; the title then uses the booking's client name.
