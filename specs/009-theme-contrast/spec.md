# Spec: theme colour contrast in CI (#228)

## Goals

Declared theme colour pairs meet WCAG 2 AA in light and dark themes, and a change that breaks one fails CI.

## Decision (owner, 2026-12-01)

A unit test reads the colours from `globals.css`. All confirmed failures are fixed, borders included; none are recorded as exceptions.

## Design

- `tests/unit/theme-contrast.test.ts` lists the pairs; `tests/unit/helpers/theme-contrast.ts` parses the `:root` and `.dark` variables, composites translucent layers and computes ratios. Text needs 4.5:1, borders and the focus ring 3:1. It runs with `npm test`.
- Stronger `--ring`, `--surface-border` and `--landing-border`. Accent hover borders use the full accent colour so hover is never fainter than the resting border.
- Calendar: free slots and navigation buttons use `--accent-foreground`; selected and booked slots keep white text on `--calendar-selected` and `--calendar-booked` (darker in the dark theme).

## Non-goals

Colours written directly in components (red error states, for example), text over images, opacity applied to whole elements, and combinations that are not listed. The booked slot keeps its 0.92 opacity; it stays at 4.5:1 or more with it.

## Acceptance

All listed pairs pass in both themes; the test fails on a deliberately low-contrast value; CI runs it.
