---
grilled: true
issue: 399
---

# Legal pages fit narrow phone screens

## Problem

The Ukrainian Privacy and Terms pages scroll sideways on narrow phones because a long word in the
`h1` does not fit.

## Measured (Chromium, production build, after fonts load)

| Page | 320 px | 375 px | 390 px |
|---|---|---|---|
| `/privacy` | +82 px | +27 px | +12 px |
| `/terms` | +6 px | 0 | 0 |
| `/en/privacy`, `/en/terms` | 0 | 0 | 0 |

- Cause: the `h1` is a fixed 37 px (`box 290 px`, content 387 px on `/privacy` and 311 px on `/terms` at 320 px).
- With 200% root font size, long words in body paragraphs overflow too (up to 47 px on `/terms`).

## Requirements (from the issue)

- FR-1: At 320, 375 and 390 px the document is not wider than the window on both locales.
- FR-2: The heading is fully readable, including with enlarged text. No clipping and no global
  `overflow-x: hidden`.
- FR-3: Text, links and the wide-screen design stay as they are.
- FR-4: Playwright checks both locales for width overflow and full heading visibility.

## Decisions

- D-1 (owner, 2026-12-19): one spec and one PR for #399 and #400 (`Closes #399`, `Closes #400`):
  same page layout, one fix, one test.
- D-2 (owner, 2026-12-19): the heading size follows the viewport on narrow screens (about 26 px at
  320 px, 30 px at 375 px, 37 px on wide screens). Long words in the heading and body wrap only
  when they still do not fit.
- D-3 (owner, 2026-12-19): "enlarged text" means a 200% root font size at 320 px. Playwright
  (`e2e/legal.spec.ts`, already in the smoke set) covers both pages on both locales at 320, 375,
  390 px and at 200% on 320 px: no document overflow, heading fully inside the window.

## Out of scope

Other pages, a shared legal-page component, and any change to the legal text.

## Found during implementation

At 200% on 320 px the header logo (sized in `rem`, 336 px wide) also pushed the page 8 px wide.
The marketing header logo now leaves room for the menu button (it also overlapped it); it
shrinks only when it would not fit. The test checks this too.
