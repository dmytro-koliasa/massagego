# #211 — Structured Data and Social Metadata

**Type:** implementation.  
**Status:** Implemented.

## Approved decisions

| ID | Decision |
| --- | --- |
| AD-1 | Minimal scope plus an image: Open Graph and Twitter tags on `/`, `/privacy`, `/terms`, using the existing `/media/hero.jpg` with localized alt text |
| AD-2 | JSON-LD contains only `Organization` and `WebSite` (name and URL). No addresses, prices, reviews, ratings or personal data |

The owner approved this on 2026-11-29.

## Behavior

- Title, description and `og:locale` (`en_US` / `uk_UA`) follow the existing locale cookie. URLs follow the current one-URL-per-page canonical policy (see #210).
- Absolute URLs, the social image and JSON-LD are emitted only when `SITE_URL` or `AUTH_URL` resolves to a public origin. Without it the Twitter card is `summary` and there is no JSON-LD.
- JSON-LD is rendered by the marketing layout, so portal pages do not include it.
- `<` is escaped in the serialized JSON-LD.
- Public masseur cards (#235) are also in the marketing shell, so they carry the same site-level JSON-LD (no per-person schema). Their own Open Graph and Twitter tags are built in `src/lib/seo/masseur-metadata.ts`: Ukrainian for everyone for now (no cookie), the masseur photo or a generated initials image (`/masseur/<slug>/preview`) as the image.

## Verification

- Unit tests: `tests/unit/public-social-metadata.test.ts`.
- Local production build: tags and JSON-LD inspected in the HTML of `/` (English) and `/privacy` (Ukrainian); `/client/login` has none.

## Limitations

- No external schema or social-preview validator was run, because there is no public origin yet (#173).
- No rich-result or ranking effect is claimed.
- Localized URLs and `hreflang` are not part of this issue (#210, decision A2).
