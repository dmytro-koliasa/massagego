# Spec: header on narrow screens (#236)

## Goals

No overlapping header controls on narrow screens: signed-out visitors (the issue), and signed-in users, whose header overlapped before this change too.

## Decision (owner, 2026-11-30)

On narrow screens the portal links move to a second header row. No menu button; links are not moved to the footer.

## Design

- Both headers (`site-header.tsx`, `site-header-marketing.tsx`): wrapping row; the navigation is last and full width below `lg` (1024px; a signed-in header does not fit one row at `md`).
- Below `sm` the brand text and language buttons are smaller so the first row fits at 360px.
- A header without portal links keeps its height. Signed-in users below `sm` still have the links hidden; their name shows from `md`.
- The skip link scroll margin is larger below `lg` (`globals.css`).

## Non-goals

Menu component, footer changes, long page titles on narrow screens.

## Acceptance

`e2e/header-narrow.spec.ts`: sign-in, privacy and terms pages at 360, 390, 640, 768, 1023, 1024 and 1280px, `en`/`uk`, light/dark: no header control overlaps another or leaves the viewport; no serious axe violations in the header; the links work at 390px. Signed-in client, masseur and admin headers have no overlaps at the same widths.
