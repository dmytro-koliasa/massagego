# Masseur communication languages (#356)

## Scope

The masseur can edit spoken languages under General information in the dashboard.
Both profile forms use the same searchable selector and localized language names.
The masseur hint explains that the selection leaves the site language unchanged.

## Visibility and existing accounts

- Only the account owner sees this selection in their profile editor. Public display
  and visibility to booking participants require separate decisions in #357.
- Catalog eligibility stays independent of the language selection.
- Existing accounts keep their stored list. New and existing masseurs with an
  empty list can save other profile fields without selecting a language.
- The application never infers spoken languages from the notification locale.

## Acceptance

- The owner can select up to eight catalog languages and remove individual
  selections. After the first selection, at least one must remain, as for clients.
- Saving and reloading restores the chosen languages in order. An omitted field
  preserves the stored list. Empty arrays and unknown IDs fail validation.
- English and Ukrainian labels and hints are available. No schema migration is needed.
