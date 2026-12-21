---
grilled: true
issue: 381
---

# Favorite masseurs in the client area

## Problem

A client who liked a masseur has to search again: city, page, filters. There is no personal list
with a fast way to the profile and the nearest free time.

## Current behaviour (read in code)

- The catalog (`client-masseurs-view.tsx`) shows cards in a grid or table. A whole card is a link
  to the profile (`/client/masseur/<slug>`); there is no other action on a card.
- The profile (`masseur-booking-view.tsx`) is served by `getClientBookableMasseur`, which returns
  only listed masseurs (`listedMasseurWhere`); hidden, blocked or deleted ones give a 404.
- The catalog query (`queryMasseurCatalog`) returns listed masseurs only and is shared by the page
  and `GET /api/masseurs`.
- No favorites exist in the database.

## Requirements (from the issue)

- Add and remove a favorite from the catalog and from the profile, without opening a card by
  accident.
- The state is the same in all views and persists per account across reload and sign-in.
- The list has an empty state with a way to the catalog. Listed masseurs show the nearest free time
  and a way to book.
- A repeated action creates no duplicate. On an error the state is restored with an explanation.
- The list is private. Hidden, blocked and deleted profiles keep today's access limits. Check two
  different client accounts.
- Works in Ukrainian and English, on phone and desktop.

## Decisions

1. **Storage is a new database table** with client, masseur and creation date, one row per pair
   (unique), removed with either account. No other table changes. The migration needs the owner's
   separate approval before it is applied.

(2. **Unavailable profiles are not shown, the record stays.** The list and its count use the same
   server filter as the catalog (`listedMasseurWhere`), so hidden, blocked and deleted masseurs
   reveal nothing. When a profile returns to the catalog it is in the favorites again. Deleting
   either account removes its records.

3. **The list is a catalog mode, not a new page.** A switch above the cards, "All" and "Favorites",
   adds the URL parameter `fav=1` to the catalog state (same validator, same return link as #391).
   Only the client's listed favorites are returned; the other filters apply on top. With no
   favorites the page says so and links to the whole catalog.

4. **Idempotent `PUT` and `DELETE` on `/api/client/favorites/<masseurId>`** with an immediate
   change and a rollback. A repeated `PUT` keeps one row, `DELETE` of a missing row is not an
   error. The server checks the client portal, an account that is not blocked or deleted, and that
   the masseur is listed (else 404); the route is rate limited. On a failure the button returns to
   its previous state and a message explains it in `en` and `uk`. The heart button sits outside
   the card link, has its own label and `aria-pressed`. Catalog and profile show one state.

5. **Limit of 20 favorites per client** (owner's choice instead of the recommended 100). The server
   checks it in the same transaction as the insert; the 21st gets 409 with a message in `en` and
   `uk` ("Favorites are full: 20. Remove one to add another"), and the button rolls back. Adding
   one that is already saved does not count and does not fail at the limit.

6. **Two pull requests under #381.** First: table, migration, `PUT`/`DELETE` route with all
   checks, server-side `fav=1` in the catalog, integration tests with two client accounts
   (`Refs #381`). Second: heart button in the catalog and the profile, the "All / Favorites"
   switch, empty state, return from the profile, i18n, e2e on phone and desktop in `en` and `uk`
   (`Closes #381`). The migration is applied only after the owner's separate approval.

## Assumptions

- A-1. Table `FavoriteMasseur`: `id`, `clientUserId`, `masseurUserId`, `createdAt`; unique on the
  pair; both foreign keys `onDelete: Cascade`; index on `clientUserId`. No change to other tables.
- A-2. `fav=1` is validated in `catalog-filters.ts` like the other parameters; only `1` counts.
  The catalog result carries a `favorite` flag per card for the signed-in client.
- A-3. The catalog count "total" and the empty state for "Favorites" use only listed favorites.
- A-4. The profile receives its favorite state on the server, so no flash after load.
- A-5. Rate limit for the route follows the existing limiter pattern; no secrets or contact data
  reach logs.
- A-6. i18n keys in `en` and `uk`; the heart button is at least 44x44 px on a phone, visible focus
  ring, contrast AA in both themes; the card link and the button never nest.
- A-7. Tests: unit for the `fav` parameter and URL round trip; integration for add, repeat, remove,
  limit 21, hidden/blocked/deleted masseur, two clients not seeing each other's list, cascade on
  delete; e2e for the heart in grid and table, the Favorites mode, empty state, error rollback and
  return from the profile.
