---
grilled: true
issue: 402
---

# Links inside About page text are visible without hover

## Problem

On `/about` and `/en/about` the Privacy and Terms links sit inside a paragraph and are underlined
only on hover. On a touch screen they look like plain text; axe reports `link-in-text-block` twice.

## Current behaviour (read in code)

- `about/page.tsx`: both links are `text-accent hover:underline` inside muted text.
- The support email link in the paragraph above is also underlined only on hover (it is semibold).

## Requirements (from the issue)

- FR-1: Both links are distinguishable without hover and not by colour alone.
- FR-2: Keyboard focus is clearly visible, Tab order is predictable, Enter opens the document in
  the page language.
- FR-3: Checked on both locales, light and dark, keyboard, touch and narrow wrapping.
- FR-4: axe passes `link-in-text-block` with no rule or element excluded.

## Decisions

- D-1 (owner, 2026-12-19): all three inline links on the About page (Privacy, Terms, support email)
  get the permanent marker. Cabinet and admin links are out of scope.
- D-2 (owner, 2026-12-19): the links are always underlined, the line gets thicker on hover, and
  keyboard focus shows the site's usual ring. Colour stays `accent`.
