---
grilled: true
issue: 429
---

# Ukrainian strings saved as question marks

## Problem

Commit 459fedd6 saved 30 strings in `src/lib/i18n/uk.ts` as `?` characters: the admin privacy
section, `authEmailDeliveryUnavailable` and `reviewUnderComplaint`.

## Requirements

- FR-1: Each affected key has a Ukrainian translation matching the English meaning.
- FR-2: A test fails if any string in the Ukrainian dictionary, nested ones included, contains `??` or
  the replacement character U+FFFD.

## Assumptions

- English strings, keys and UI layout do not change.

## Tests

- Unit: `tests/unit/i18n-dictionaries.test.ts`.

## What this check cannot catch

A wrong or meaningless translation, or a single lost character inside a word. Agreed as good
enough (owner, 2026-12-19).
