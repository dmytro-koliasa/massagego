# #209 — Static Rendering Strategies for Public Routes

**Type:** investigation and decision. No application behavior changed.  
**Status:** Accepted by the owner on 2026-11-29 — keep public routes dynamic.  
**Evidence baseline:** `feat/208-a11y-runtime-quality` at `4df4fca`; Next.js 16.4.6, without Cache Components.

## Recommendation

**Keep public routes dynamic.** Revisit once the locale URL strategy (#210) and production host (#173) are decided.

Public masseur cards `/masseur/<slug>` (#235) are dynamic too, but cache-ready: the page reads no cookies or session and has no per-visitor content. Static or cached rendering of them, together with language URLs, is #272.

The nearest free time on that card (#281) is a process cache of about 60 seconds holding only the next bookable instant. The page itself stays dynamic. Place-type labels are selected (#282). Phone, street addresses and email are still not selected. #272 can replace that cache with route revalidation.

## Current dynamic causes

| Cause | Location | Affects |
| --- | --- | --- |
| `cookies()` for locale and theme | `src/app/layout.tsx` | Every page under the root layout |
| `cookies()` for locale (page and `generateMetadata`) | `(marketing)/privacy`, `(marketing)/terms` | Those pages |
| `cookies()` for locale (`generateMetadata`) | `(marketing)/page.tsx` | `/` |
| `auth()` / `searchParams` | portal pages | Portals (must stay dynamic) |
| `dynamic = "force-dynamic"` | `robots.ts`, `sitemap.ts` | Intentional: origin is resolved at request time (#203) |

Removing only the page-level calls does not make any page static, because the root layout still reads cookies.

## Measurements

Local `next start` on the existing production build (2026-11-27), 10 sequential requests per route, loopback:

| Route | Median TTFB | Max |
| --- | --- | --- |
| `/` | 12 ms | 34 ms |
| `/privacy` | 11 ms | 36 ms |
| `/terms` | 9 ms | 49 ms |

- All three respond with `Cache-Control: private, no-cache, no-store`, so a CDN cannot cache them.
- The prerender manifest contains only `/_global-error` and `/favicon.ico`.
- These numbers exclude network distance and serverless cold starts. They say nothing about production TTFB, which depends on the host (#173).
- #205 found homepage LCP of about 6.0–6.2 s under Lighthouse simulate and about 130–150 ms observed. With local TTFB near 10 ms, server rendering is not a visible contributor in the local lab.

## Alternatives

| Option | What changes | Benefit | Cost and risk |
| --- | --- | --- | --- |
| **A. Keep dynamic** | Nothing | Correct locale and theme in server HTML | No CDN caching of public HTML |
| **B. Static English HTML, locale applied on the client** | Remove `cookies()` from the root and marketing pages; move `/privacy` and `/terms` copy to client-side selection | Public pages cacheable | Ukrainian users see English first, including `lang`, title and description. Dark-theme conditionals driven by `useTheme()` (marketing header, footer) render the light variant until hydration |
| **C. `dynamic = "force-static"`** | Segment config | Smallest diff | `cookies()` returns empty, so server HTML is always English and light. Same flashes as B, and easy to miss in review |
| **D. Locale in the URL, prerendered per language** | Routing change | Static and correct per language; independently indexable | Needs the #210 decision; touches links, canonicals, sitemap and auth redirects |
| **E. Separate root layouts for marketing and portals** | App structure change | Isolates portal cookie reads from marketing | Does not solve locale by itself; navigation between root layouts is a full page load |
| **F. Cache Components / PPR** | Experimental or opt-in rendering model | Static shell with dynamic parts | Out of scope for this issue and requires explicit owner approval |

## SEO implications

- Dynamic rendering is not an indexing defect: public copy is in server HTML.
- A crawler without cookies receives English. B and C would not change that, and would not make Ukrainian content indexable. Only a URL-based strategy (D) addresses it.

## Dependencies and risks for any later change

- **#210:** decides whether D is on the table. B or C implemented first would likely be reworked.
- **#173:** determines whether CDN caching gives a measurable benefit.
- **Canonical origin:** `publicPageMetadata` resolves the origin from environment variables. Static pages would freeze it at build time, the problem `robots.ts` and `sitemap.ts` avoid.
- **Privacy:** static output must never include session-dependent content. The marketing shell has no session provider (#206), which should stay true.

## Limitations

- B and C were assessed by reading the code and installed Next.js docs. No spike was built.
- No production or throttled-network TTFB was measured.

## Decision

Option **A** (keep dynamic) is accepted. Locale URLs for public pages were also chosen in #210 (prefix `/uk`, after #173); evaluate static prerendering again as part of that work. Any implementation needs a separate approved issue.
