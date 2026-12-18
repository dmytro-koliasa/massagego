---
grilled: true
issue: 427
---

# Account-deleted confirmation returns 404

## Problem

After deleting an account, a client or masseur is sent to `/account-deleted` (or
`/account-deleted/pending`). The proxy treats these as marketing paths and rewrites them to
`/uk/account-deleted`, which does not exist.

## Requirements

- FR-1: `/account-deleted` and `/account-deleted/pending` are not rewritten to a locale path.
- FR-2: Both pages render in Ukrainian and English (language comes from the stored locale, as on
  other portal pages).

## Assumptions

- Other strings corrupted by the same commit (admin privacy section, `authEmailDeliveryUnavailable`,
  `reviewUnderComplaint`) are a separate defect and out of scope.
- No change to the page structure, the deletion API or the data model.
- The deletion e2e specs are updated to expect the confirmation page instead of the old toast and
  login redirect.
- `e2e/client-delete-account.spec.ts` joins `e2e/smoke-specs.txt`, so CI covers the confirmation.

## Tests

- Unit: `tests/unit/i18n-routing.test.ts`.
- E2E: `e2e/client-delete-account.spec.ts`, `e2e/masseur-delete-account.spec.ts`.
