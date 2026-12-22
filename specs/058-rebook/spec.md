---
grilled: true
issue: 382
---

# Book again from the session history

## Problem

To visit a masseur again, a client repeats the search and picks the service again. There is no
short path from a past session to a new booking with the current conditions.

## Current behaviour (read in code)

- A session card (`session-details-card.tsx`, in a dialog and on `/client/sessions/<id>`) shows
  the session and has `profileHref`, a link to the masseur's profile, when the profile can be
  opened. It has no "book again" action.
- The profile (`/client/masseur/<slug>`, `masseur-booking-view.tsx`) holds the booking form:
  massage type, service place, home address, hours and a private note. All start empty; the
  place is preset only when the masseur offers one.
- The profile is served by `getClientBookableMasseur`: hidden, blocked or deleted masseurs give a
  404. Today's offers (`massageTypes`, `servicePlaces`) and availability come from the same read.
- The booking is created by `create-client-booking.ts` with the current rules (window, overlap,
  lead time, minimum length of a home visit, cancel cutoff). Nothing is created before the
  client confirms.
- A booking keeps `massageType`, `servicePlace`, `clientAddress` and `note`.

## Requirements (from the issue)

- Open the same masseur's form from an available card of a past session.
- Earlier massage type and place are filled in only when the masseur still offers them; if one is
  gone, the client picks another.
- The client chooses the time again and confirms the place. The private note and the home
  address are never copied into the new booking.
- Current limits apply: availability, overlap, lead time, home-visit minimum length, cancellation.
  A booking exists only after confirmation.
- Check: hidden profile, no free time, changed services, a repeat home visit.
- Works in Ukrainian and English, on phone and desktop.

## Decisions

1. **The earlier choice travels as link parameters, checked on the server.** The action leads to
   `/client/masseur/<slug>?type=<massage type>&place=<service place>`. The profile page keeps only
   the values the masseur offers now and drops the rest without a message. Home address and
   private note are never in the link and never copied. No booking is read by id, so there is no
   ownership lookup, and the link still works after the old booking is removed by retention.

2. **"Book again" sits on the session card, for finished and cancelled sessions with an openable
   profile.** It stands next to the profile link in `session-details-card` (dialog and
   `/client/sessions/<id>`) and shows only when `profileHref` is set. Upcoming and ongoing
   sessions have no such button; hidden, blocked and deleted masseurs give none, as their profile
   link is absent too.

3. **A short notice when the earlier choice no longer applies.** Decision 1 is refined: when the
   link carries a massage type or place that the masseur no longer offers, one line above the
   form (`role="status"`, `en` and `uk`) says the earlier service or place is not offered and
   asks to choose another. It does not block the form and goes away once a value is chosen. The
   server decides what was dropped, so a forged link cannot trigger it for values it never had.
   Values that did apply stay editable. Nothing is said when everything was filled in. A home
   visit always asks for the address again.

4. **No special handling when there is no free time.** The link opens the ordinary profile, which
   already shows the nearest free time or that there is none. The preset values are kept and no
   booking can be made, exactly as today. The button on the card does not look up free time (it
   could disagree with the profile within a minute). Subscribing to free time stays with #386.

5. **The booking is created by the same route as any booking.** `POST /api/bookings` and its
   checks (window, overlap, lead time, home-visit minimum length, cancellation cutoff) do not
   change, and there is no schema change, new route or new right. The link only presets the form,
   so a forged link cannot get past a server check. The tests pin this for a repeat home visit and
   for changed services.

6. **One pull request.** The change is small (link parameters, server-side filtering on the
   profile page, one button, one notice, texts and tests) and has no database or API change.

## Assumptions

- A-1. Parameters `type` and `place`; ids come from the existing lists (`massage-types`,
  `service-places`); anything else, including a list or an over-long value, is ignored.
- A-2. The profile page filters them against `getClientBookableMasseur` (offers now) and passes
  `initialMassageType`, `initialServicePlace` and `presetDropped` to the booking view.
- A-3. The form keeps its rule of presetting the only offered place; a value from the link wins
  when it is offered.
- A-4. The button is a link (keyboard focusable, visible focus, name "Book again" / "Записатися
  знову"); it is not shown in the masseur portal.
- A-5. The card needs the masseur's slug or id, which `profileHref` already holds; the link is
  built from it. A custom massage type (free text) is not carried, only standard ids.
- A-6. i18n keys in `en` and `uk`: button label, notice text.
- A-7. Tests: unit for the parameter parser and the link builder; integration for the page data
  (offered value kept, dropped value reported, hidden masseur gives none); e2e: finished session
  shows the button, the form is preset, the note and the address are empty, a dropped value shows
  the notice, `en` and `uk`, phone and desktop; a repeat home visit asks for the address again.
