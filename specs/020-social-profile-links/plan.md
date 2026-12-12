# Plan: Social profile links (#310)

Implements [spec.md](spec.md) decisions 1–11. Style ref: [icon-style-ref.png](./icon-style-ref.png).

## Primary goal

Masseurs and clients store optional per-network `https` social URLs; signed-in viewers see real links; public guests see square line-art icons only (no URLs, no `<a>`), with locked copy + toast.

## What exists today

- Profile writes: `src/app/api/client/profile/route.ts`, `src/app/api/masseur/profile/route.ts` + Zod in `src/lib/validation/profile.ts`.
- JSON-on-User pattern: `communicationLanguages` via `src/lib/communication-languages.ts` + serialize/parse in `src/lib/client-profile.ts`.
- Public card: `src/lib/public-masseur-profile.ts` + `PublicMasseurView`; phone/address omitted for guests.
- Client booking view: `src/components/masseur-booking-view.tsx` (signed-in client sees masseur phone).
- Public revalidate: `revalidatePublicMasseurPaths` already called from masseur profile PATCH.
- Client profile UI: `src/components/client-profile-card.tsx`; masseur general: `profile-general-section.tsx` / dashboard.
- Burger chrome color: `currentColor` / `text-foreground` (and on-dark white) in header `MenuIcon`.

## Allowed patterns (copy, don’t invent)

- Mirror `communicationLanguages`: catalog module + parse/serialize + Zod refine; store `String @default("[]")` on `User`.
- Extend existing profile PATCH + rate limits; do **not** add `/api/.../social`.
- Public guest DTO: networks only; signed-in portal DTO: networks + url (same split as phone).
- Icons: small SVG components under `src/components/icons/` (like `check-icon.tsx`); square control with `border` + `currentColor` stroke.
- Toast: existing `sonner` / app toaster patterns.
- External links when allowed: `target="_blank"` + `rel="noopener noreferrer"` (match existing outbound links).
- Tests: unit next to lib; integration on profile routes + public profile query; e2e extend public masseur profile suite.

## Anti-patterns

- Do **not** put social URLs in public HTML, RSC props, or OG metadata for guests.
- Do **not** use `<a href="">` / `#` placeholders on the public card.
- Do **not** hard-code neon cyan from the ref; use theme tokens / `currentColor`.
- Do **not** add OAuth, join tables, or networks outside the six-id catalog in MVP.
- Do **not** show client socials on public/catalog surfaces.

## Slices

### 0. Catalog + parse/serialize + Zod (unit)

- Add `src/lib/social-links.ts`: network ids, labels keys, `parseSocialLinks` / `serializeSocialLinks`, URL refine (`https`, ≤300).
- Add Zod pieces used by client + masseur profile schemas (`socialLinks` optional map/array).
- Unit tests: valid/invalid URLs, unknown network rejected, empty clears, round-trip JSON.

**Serves goal:** shared contract before DB/UI.

### 1. Prisma + profile API persist

- Migration: `User.socialLinks String @default("[]")`.
- Wire client + masseur profile GET/PATCH select + persist via serialize helpers.
- Masseur PATCH already revalidates public paths — ensure social-only changes still hit that path (no special-case skip).
- Integration: PATCH save/load; invalid URL → 400 with code/message.

**Serves goal:** durable storage + server authority.

### 2. Icons + edit UI (masseur + client)

- Six square line-art SVG icons (`currentColor`); shared `SocialNetworkIcon` / locked vs linked controls.
- Masseur dashboard + client profile: edit fields per network (URL inputs), Save through existing profile Save.
- i18n EN/UK: section title, per-network labels, help, validation errors.

**Serves goal:** owners can manage links.

### 3. Display surfaces + public lock

- Public card: if any networks configured → icon row (buttons) + locked copy; click → toast; **no** urls in `getPublicMasseurProfile` guest payload; **no** social `<a>`.
- Signed-in `/client/masseur/[slug]`: real links for masseur socials.
- Masseur booking/session client context: show client social links when present.
- E2E: public HTML has no social URLs/`href` for socials; icons visible; toast on click; signed-in sees `<a href="https://…">`.

**Serves goal:** visibility rules from grill.

### 4. Docs sweep (thin)

- Note field in `docs/business/data-model-changes.md` (optional short line).
- Grep: no guest path selects/returns social URLs.

**Serves goal:** docs/consistency.

## Suggested order

0 → 1 → 2 → 3 → 4 (lib/Zod before migration/API; API before UI; display/public last).

## Out of scope

About-page org socials · OAuth · extra networks · Cache Components · paid icon packs.
