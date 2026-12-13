---
grilled: true
---

# Display saved communication languages (#357)

## Masseur languages

Show the masseur's saved communication languages in three places:

- Public masseur profile, including guests when the profile is public.
- Booking page.
- Existing booking details in the client portal.

Preserve the existing access rules for each page. Leave the cards in the
catalog grid unchanged, even when the masseur has selected languages.

## Client languages

Show the client's saved communication languages directly below the client's
name in the booked-slot dialog of the masseur's calendar. Use the same access
rules as for the client details in that booking. No separate client card is
required.

For manual bookings without a linked client account, omit the entire language
block. Do not add a manual language field or infer a language for the client.

Treat a language saved in communicationLanguages during client registration
like any manually selected language. Never fall back to preferredLocale or
the current interface language when the stored list is empty.

## Display count and order

Keep the saved selection order in all four views. On desktop, show all
selected languages, wrapping as needed. On mobile, show the first three
initially. When more are available, offer a button to reveal the rest.

## Freshness

Read both participants' current saved languages when booking details are
loaded. Existing bookings reflect profile edits on the next data load.
Do not store a language snapshot on the booking or change the database schema.

## Appearance

On the public profile and booking page, place the languages after the
masseur information and before social links, massage types and gallery.
In the client's booking details, place them directly below the masseur's name.

Use the same localized heading in all four views: “Мови спілкування” (uk)
and “Communication languages” (en).

On the public profile, use the same gradient badges as the massage types.
Keep transparent badges with a thin purple outline in the other three views.
Omit the removal controls used in profile editors.
Only the mobile disclosure button is interactive.

## Implementation and verification

Use existing profile, booking, and availability reads, including GET
/api/bookings and GET /api/masseur/availability. Parse stored IDs on the
server with the existing catalog parser. Keep existing access checks and
public profile revalidation. Never expose client languages in public data.
No new endpoints, writes or validation changes are needed.

Test empty, invalid and registration-seeded lists, ordering and profile edits.
Verify booking ownership and anonymous access restrictions in integration
tests. Check both locales and themes on desktop and mobile. The disclosure
button needs a localized accessible name, keyboard operation, visible focus
and an accurate expanded state. Verify WCAG AA contrast and wrapping.

## Acceptance

- When no languages are saved, omit the entire block in all four views,
  including its heading, badges, disclosure button and spacing.

- With saved languages, all three views show the masseur's selection to
  viewers who already have access.
- The same masseur's catalog grid card displays no communication languages.
- Opening a booked slot with saved client languages shows them below the
  client's name and before the massage type.
- With eight saved languages, desktop shows all eight. Mobile initially shows
  three and reveals the remaining five in order on activation. With three or
  fewer languages, no disclosure button appears.
