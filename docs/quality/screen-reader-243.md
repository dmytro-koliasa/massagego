# Screen reader check without a person (#243)

Spec: `e2e/a11y-screen-reader-243.spec.ts`, rules in `e2e/helpers/aria-audit.ts`. Run: `npx playwright test e2e/a11y-screen-reader-243.spec.ts` (needs the test database, see [testing.md](../testing.md)).

## What it checks

Each page is opened in English and in Ukrainian. The test reads the accessibility tree of the page (`ariaSnapshot()`, the tree NVDA reads) and checks:

- the page language (`html lang`) matches the interface language;
- one `banner`, one `main`, one `contentinfo`; the skip link is the first link;
- one `h1`, the page starts with it, heading levels go down one step at a time;
- every button, link, field, tab, dialog and landmark has a name;
- no interface text is left in English on the Ukrainian page (names are compared with the English page; seeded test names, times, "Email", "Telegram" and the brand are ignored).

Pages: home, privacy, terms, client / masseur / admin sign-in, client catalog, masseur page with the calendar, both notification pages, masseur dashboard, admin users and complaints.

## What it does not check

- It does not run NVDA, and it does not judge how the page sounds, how long it takes to read or how easy it is to use. A person with a screen reader would still find things this does not.
- Ukrainian speech quality of a voice.
- Pages and states that need data the test does not create (an open dialog, a booked slot, error messages).

If real NVDA is wanted later, [Guidepup](https://github.com/guidepup/guidepup) can drive it from a test; that needs a new dependency and the owner's approval.

## Known findings

The test lists today's findings in `KNOWN` and fails on a new one and when a listed one disappears. Fixing an issue means deleting its lines there.

| Issue | Finding | Where |
|---|---|---|
| #263 | Theme button ("Switch to dark theme") and the toast region ("Notifications alt+T") are English in Ukrainian | Every page |
| #264 | Phone input has no accessible name; country list name is not translated | Client registration, masseur profile |
| #265 | Masseur card status ("Nearest: today…", "No free time") is English in Ukrainian | Client catalog |
| #266 | First heading is an h2 before the h1; calendar week heading is an h4 after an h2 | Masseur page, sessions calendar |
