# Spec: English and Ukrainian dictionaries match (#229)

## Goals

The unit tests fail when `en.ts` and `uk.ts` differ in structure.

## Decision (owner, 2026-12-01)

A runtime unit test over the real dictionaries; no change to application code or the localization approach.

## Design

`tests/unit/i18n-dictionaries.test.ts` uses `tests/unit/helpers/dictionary-diff.ts`, which walks both dictionaries recursively and reports missing keys, different value types, different array lengths, empty strings and different `{placeholder}` sets (order is ignored).

## Non-goals

Translation quality, text length, keys that no code uses.

## Acceptance

Removing a key from either dictionary fails the test; it runs with `npm run test:unit`. No differences existed when it was added.
