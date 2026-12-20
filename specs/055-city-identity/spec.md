---
grilled: true
issue: 403
---

# One city, one catalog filter

## Problem

The catalog filters by exact `cityPlaceId`, a Nominatim `place_id`. Nominatim documents that it is
not persistent, so two profiles from one city can land in two groups. No duplicates are confirmed in
real data (the local database holds demo data only).

## Current behaviour (read in code)

- A profile (client or masseur) stores `cityPlaceId`, country code, `cityNameEn`, `cityNameUk`,
  latitude, longitude and the legacy free-text `city`. No region is stored.
- `cityNameEn` and `cityNameUk` receive the same string: the name in the language of the search.
- The catalog builds its city list with `distinct` on `cityPlaceId`; the filter value and saved links
  are `id:<placeId>`, `name:<legacy>` or `all`. The client's own city is the default filter.

## Requirements (from the issue)

- FR-1: Duplicates can be detected without changing data.
- FR-2: A stable link between a city, existing profiles and new search results, using country,
  region and coordinates; never merge on name alone.
- FR-3: One city with a changed external ID has one filter; old and new profiles are found. Same-name
  places, both languages, pagination and old links are covered.
- FR-4: Transition options, integrity check, handling of disputed matches and rollback are written
  down. Schema or data changes need separate owner approval.
- FR-5: Tests for matching, filtering and previously stored values.

## Decisions

1. **The link between IDs is computed at query time; no schema or data change.** The catalog groups
   records of one city and filters by all their IDs. Stored rows are not rewritten, saved links with
   any of the IDs keep working, and rollback is a code revert. Accepted cost: a disputed match can
   only be corrected by changing the rule.
2. **Same city means same country and centres at most 1 km apart; names are not compared.** This
   covers "Київ" and "Kyiv", because Nominatim returns the same coordinates for one object in every
   language. Region is not stored, so FR-2 is met with country and coordinates only. Accepted cost:
   if a centre moves more than 1 km in OpenStreetMap, the duplicate stays.
3. **A merged city is labelled in the script of the interface language.** Ukrainian shows a stored
   Cyrillic name, English a stored Latin one; if the group has none, the most common name is shown.
   No extra storage or external request.
4. **Duplicates are reviewed in a new admin section** (the owner chose it over a read-only script).
   It changes no data and uses the same matching rule as the catalog. It also serves as the FR-4
   integrity check. Access is admin only, through the existing admin guards.
5. **The section lists merged groups and suspicious pairs.** Merged groups are those with more than
   one ID or name. Suspicious pairs are same-named places at most 10 km apart that the rule did not
   merge. Each entry shows country, names, IDs, coordinates and the numbers of clients and masseurs,
   without personal data and without links to profiles.

## Assumptions

- A-1: Grouping is transitive: if A matches B and B matches C, all three are one group.
- A-1a: City data comes from the browser, so only listed masseurs' cities link IDs to each other and
  give a group its names. Any other ID (a client's, an old link) may join the nearest such group
  but never connects two, and never names one.
- A-2: A record without a country code or coordinates is grouped only by its own ID. Legacy rows
  with free text and no ID are not merged.
- A-3: The filter value stays `id:<placeId>`. A group is represented by the ID with the most listed
  masseurs (ties: the smallest ID). Any ID of the group, from a link or from the client's own
  profile, selects the whole group. An ID that no profile stores behaves as it does today.
- A-4: Groups are computed on each request from stored rows; nothing is cached.
- A-5: The admin section is translated (`en`, `uk`), has a navigation link, an empty state and the
  error handling of the other admin pages, and works on a narrow screen. Counts exclude deleted
  accounts.
- A-6: Name comparison for suspicious pairs ignores case and surrounding spaces.
- A-7: No migration, no new dependency, no external request. It is one pull request.
- A-8: Tests: unit for matching and labels; integration for the catalog filter (two IDs of one city,
  same-named places, both languages, pagination, old links) and for admin-only access; one e2e check
  of the admin section.

## Rollback and disputed matches

Reverting the code restores the previous behaviour, because no data changes. A wrong or missing
match is visible in the admin section and is fixed by changing the matching rule.
