---
grilled: true
---

# Spec: Social profile links (#310)

Status: grilled; plan + tasks drafted (awaiting owner approval to implement). Issue: [#310](https://github.com/dmytro-koliasa/massagego/issues/310). Branch: `feat/310-social-profile-links`.

## Goals

Masseurs and clients can optionally save links to their own social / web profiles and show them on the agreed product surfaces. MassageGo does not invent company social accounts or OAuth “Connect Instagram” integrations.

## Current state (facts)

- Prisma `User` has phone, addresses (masseur), `communicationLanguages`, Telegram chat linkage for notifications — **no** social URL fields.
- Public masseur card (`/masseur/[slug]`) never exposes phone or office address to guests; those appear after client sign-in on portal surfaces.
- Profile edit UIs: masseur dashboard general/services sections; client dashboard profile card.
- External links elsewhere use `target="_blank"` + `rel` patterns already in the app (to be reused).

## Out of scope

- MassageGo About / org social accounts.
- OAuth connect flows, scraping avatars/followers.
- Architecture or i18n-system changes beyond new dictionary keys and profile fields.
- Networks outside the fixed MVP catalog (follow-up if needed).

## Decisions

1. **Storage / network set:** fixed catalog with first-party SVGs: `instagram`, `telegram`, `facebook`, `tiktok`, `youtube`, `website`. Zero or one URL per network. Persist as JSON on `User` (`socialLinks String @default("[]")` → `[{ "network": "instagram", "url": "https://..." }]`). No join table for MVP.
2. **URL rules:** absolute `https://` only; max **300** characters; reject relative / `http:` / `javascript:` / `data:`; empty string clears that network.
3. **Icon chrome:** line-art SVG icons (style ref: [`icon-style-ref.png`](./icon-style-ref.png)). Container is a **rounded square** (not circle), matching the header burger control’s square hit-area language. Stroke / fill color follows burger: `currentColor` from the same chrome tokens as the burger button (`text-foreground` / on-dark white), light + dark — not a hard-coded cyan. Soft glow optional only if theme-safe; prefer token color over literal neon hex from the ref.
4. **Edit:** masseur + client profile settings can add/edit/remove links (per-network URL fields or equivalent).
5. **Masseur display (signed-in):** real external links (`<a href>` + new tab + `rel`) on client portal masseur surfaces (e.g. `/client/masseur/[slug]` booking view) and on the masseur’s own edit UI.
6. **Public masseur visibility:** same *principle* as phone/address — **URLs are not given to guests**. Guests see:
   - SVG icons for networks the masseur configured;
   - **no `<a>` / link tags** for those icons (`button` or non-link) — no empty/placeholder hrefs;
   - short copy that links are available after sign-in;
   - icon click → toast that links are available after signing into an account.
   Public HTML/RSC must not embed raw social URLs or social `<a>` tags for guests (same bar as phone/address e2e).
7. **Client links for masseurs:** client edits on their profile. Masseurs see the client’s real links only on booking/session client-context surfaces. No public or catalog display of client socials.
8. **API / freshness:** extend existing client + masseur profile PATCH (Zod + portal guards). No dedicated social-only route. After masseur social save → `revalidatePath` for the public masseur card (same family as other public-card fields).
9. **i18n:** EN + UK labels, help, validation errors, public locked copy + toast via `src/lib/i18n`.
10. **Authority:** server enforces URL rules and portal ownership; public guest profile query returns network ids only — not URLs.
11. **Tests:**
    - **Unit:** Zod accepts valid `https` ≤300; rejects `http` / schemes / overlong; parse/serialize catalog.
    - **Integration:** PATCH persists; guest public payload omits URLs; signed-in client payload includes URLs.
    - **E2E:** public shows icons + locked copy; no social URLs/`<a>` in HTML; icon click shows toast; signed-in client sees real links.

## Contract

- **Prisma `User`:** add `socialLinks String @default("[]")` (+ migration).
- **Zod:** profile write schemas accept social map/array constrained to catalog + Decision 2.
- **Public read DTO:** `{ network: SocialNetwork }[]` (or similar) without `url` for guests; signed-in portal DTO includes `url`.
- **UI:** shared icon components; public locked row vs linked row variants.

## Acceptance criteria

- [x] Grill done; decisions recorded (`grilled: true`).
- [ ] Masseur can save zero or more social links and see them on profile edit UI.
- [ ] Client can save zero or more social links and see them on profile edit UI.
- [ ] Saved links render as safe external links (new tab + `rel`) on agreed signed-in views.
- [ ] Invalid URLs rejected with clear localized errors.
- [ ] Public masseur page: icons + locked copy + click toast; **no** raw URLs and **no** social `<a>` in HTML/RSC; signed-in clients see real links.
- [ ] Masseur social save revalidates public card.
- [ ] EN and UK copy for labels/help/locked state/toast.
- [ ] Unit / integration / e2e cover Decision 11.

## Grill log

1. **Public visibility:** URLs locked like phone/address; guests: SVG icons + locked copy + toast; no social `<a>`; signed-in: real links; guest payload omits URLs.
2. **Networks + storage:** Instagram, Telegram, Facebook, TikTok, YouTube, Website; 0–1 URL each; JSON on `User`.
3. **Icon style:** line-art; square like burger; `currentColor` / chrome tokens (not hard-coded cyan); ref `icon-style-ref.png`.
4. **Client social visibility:** client profile edit; masseur sees links only on booking/session context; never public/catalog.
5. **URL validation:** `https` only, max 300; empty clears network.
6. **API / freshness:** extend existing profile PATCH; revalidate public masseur path after masseur save.

## Grill notes (skipped / covered)

- **Conflicts / double-submit:** normal profile PATCH idempotency; no booking-style 409.
- **Timezones:** N/A.
- **Rate limits / PII:** reuse existing profile mutation limits; do not log full social URLs in app logs beyond normal error paths.
- **Custom lint/CI:** none for MVP.
- **Size:** one reviewable feature PR (migration + UI + tests); icons can land in the same PR as thin SVG modules.
