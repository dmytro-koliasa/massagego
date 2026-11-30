# Spec: skip to content link (#227)

## Goals

Let keyboard and screen reader users bypass the header (WCAG 2.2, 2.4.1).

## Decision (owner, 2026-11-30)

The target is the page's own `<main>`, not an extra wrapper or a script that searches for it.

## Design

- `src/components/skip-link.tsx`: a plain anchor, first in the public and portal layouts, off screen until focused; text in `src/lib/i18n`.
- Every page `<main>` spreads `mainContentProps` (`src/lib/main-content.ts`): shared `id` and `tabIndex={-1}`. A new page needs it too.
- `globals.css`: scroll margin for the sticky header; no focus outline on the whole content area.

## Non-goals

Header layout (#236), other bypass links, standalone 404 and error pages (they have no header).

## Acceptance

`e2e/skip-link.spec.ts`: on public, sign-in, client, masseur and admin pages there is one `main`, the first Tab shows the link, Enter focuses `main`, the heading stays below the header and the next Tab is not in the header; `en`/`uk`, light/dark, 390 and 1280 px.
