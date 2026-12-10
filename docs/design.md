# Design guide

How MassageGo looks and how to keep it consistent. It describes the current design (#244); it does not propose a redesign. A unit test (`tests/unit/design-guide.test.ts`) fails when the colour tables below stop matching `src/app/globals.css` or a colour variable is missing from them.

## Principles

- **Colours come from variables.** Components use theme colours (`text-foreground`, `bg-surface`, …), never a raw hex, so both themes work.
- **Two themes, one structure.** Light is the default; `html.dark` switches the variables. The choice is stored in `localStorage` and the `serein-theme` cookie, so the server renders the right theme.
- **Two languages.** English and Ukrainian; Ukrainian text is usually longer. Never hard-code visible text; see `src/lib/i18n`.
- **Reuse before adding.** Use the components and class helpers listed below before writing new ones.

## Colours

Defined in `src/app/globals.css` (`:root` for light, `.dark` for dark). A dash in the dark column means the dark theme keeps the light value.

### App colours

Tailwind names: `bg-background`, `text-foreground`, `text-muted`, `text-accent`, `bg-accent`, `text-accent-foreground`, `bg-accent-soft`, `bg-surface`, `border-surface-border`. Opacity modifiers work (`bg-background/70`, `border-accent/40`).

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--background` | `#f5f2f8` | `#07070c` | Page background, field background |
| `--foreground` | `#16121f` | `#f4f2f8` | Body and heading text |
| `--muted` | `#585270` | `#9a96a8` | Secondary text, labels, hints |
| `--accent` | `#7e22ce` | `#e879f9` | Links, primary buttons, focus border, active states |
| `--accent-foreground` | `#ffffff` | `#07070c` | Text on a filled accent button |
| `--accent-soft` | `rgba(126, 34, 206, 0.14)` | `rgba(232, 121, 249, 0.14)` | Tab tracks, hover and selected rows, photo placeholders |
| `--surface` | `rgba(255, 255, 255, 0.9)` | `rgba(16, 14, 28, 0.82)` | Cards and dialogs |
| `--surface-border` | `rgba(126, 34, 206, 0.62)` | `rgba(232, 121, 249, 0.56)` | Borders of cards, fields and tables; calendar grid |
| `--ring` | `rgba(126, 34, 206, 0.65)` | `rgba(232, 121, 249, 0.6)` | Keyboard focus ring |
| `--glow` | `rgba(126, 34, 206, 0.16)` | `rgba(168, 85, 247, 0.28)` | Declared but not used by any component |

### Home page colours

The home page and the signed-out header and footer use their own set, `--landing-*`, used as `text-[var(--landing-fg)]`.

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--landing-bg` | `#f5f2f8` | `#05050a` | Home page background |
| `--landing-fg` | `#16121f` | `#f7f5fb` | Text |
| `--landing-title` | `#16121f` | `#ffffff` | Large titles and the brand name |
| `--landing-muted` | `#585270` | `#a39eb4` | Secondary text |
| `--landing-accent` | `#7e22ce` | `#f0abfc` | Accent text, chips and hover borders |
| `--landing-accent-strong` | `#6b21a8` | `#e879f9` | Declared but not used by any component |
| `--landing-border` | `rgba(126, 34, 206, 0.62)` | `rgba(240, 171, 252, 0.48)` | Card and chip borders |
| `--landing-card` | `#ffffff` | `rgba(12, 10, 22, 0.78)` | Path cards |
| `--landing-glow` | `rgba(126, 34, 206, 0.14)` | `rgba(168, 85, 247, 0.35)` | Glow behind the hero |

### Calendar colours

Free slots and calendar buttons use `--accent` with `--accent-foreground` text. Selected and booked slots use white text on:

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--calendar-selected` | `color-mix(in srgb, var(--accent) 70%, #000)` | — | Selected slot |
| `--calendar-booked` | `color-mix(in srgb, var(--muted) 55%, #7a6a5a)` | `color-mix(in srgb, var(--muted) 10%, #7a6a5a)` | Booked slot (darker in dark so white text keeps its contrast) |

### Colours outside the variables

- Destructive actions and errors use Tailwind red in the component, with a dark variant: `text-red-700 dark:text-red-400`, `border-red-600/50`, solid `bg-red-600 text-white` for confirmed destructive buttons.
- Toasts use the `sonner` library with `richColors`.
- Text over photos is not covered by the contrast test.
- Not colours to reuse: `--hero-scrim` (declared, not used), `--select-chevron` (the dropdown arrow image) and `--landing-overlay` (the home hero gradient).

## Contrast

WCAG 2 AA: 4.5:1 for text, 3:1 for large text and parts of the interface (borders, the focus ring).

`tests/unit/theme-contrast.test.ts` lists the pairs that are checked in both themes: every text colour on the page, on a card and on a soft accent background, the focus ring, borders, filled buttons, the home page set and calendar slots. It runs with `npm test`. When you add a foreground and background combination, add the pair there. It does not see colours written in components, text over images or pairs that are not listed; the axe scans in `e2e/a11y-axe-208.spec.ts` cover rendered pages.

## Typography

| Role | Font | Notes |
|---|---|---|
| Headings, brand, eyebrow | Unbounded (`font-display`), weights 500–800 | Latin and Cyrillic |
| Everything else | Manrope (`font-sans`), weights 400–700 | Default on `body` |

| Element | Classes |
|---|---|
| Page title (`h1`) | `font-display text-4xl tracking-[-0.03em] text-foreground sm:text-5xl`; status screens use `text-3xl` |
| Section title (`h2`) | `text-xl font-bold tracking-[-0.02em] text-foreground`; smaller sections use `text-lg` or `text-base font-semibold` |
| Body | `text-sm` (most common), `text-base` for intro text |
| Labels and hints | `text-sm text-muted`; `text-xs` for small notes |
| Buttons | `text-sm font-medium`; primary form buttons `font-semibold` |

## Shape, size and layout

- **Page width:** `mx-auto w-full max-w-6xl px-[15px]`; narrower pages use `max-w-3xl`, `max-w-2xl` or `max-w-xl` (status screens).
- **Header:** 4.25rem tall from `lg` (1024px) up; below that the portal links move to a second row (#236).
- **Cards and dialogs:** `rounded-2xl border border-surface-border bg-surface`, padding `p-4 sm:p-6` or `p-6 sm:p-8`.
- **Fields:** square (`rounded-none`), `h-12`, `border-surface-border`, focus: `border-accent` plus a `ring-2` in `--ring`.
- **Buttons:** `rounded-lg`; `h-11` for page actions, `h-12` in forms; primary is `bg-accent text-accent-foreground hover:opacity-90`; secondary is bordered with `hover:border-accent`.
- **Hover borders** use the full accent colour, so a hovered border is never fainter than the resting one.
- **Touch targets:** at least `h-11` (44px) for anything the user taps.
- **`--radius-control`** (`0.5rem`, the same as `rounded-lg`) is the radius of shared form buttons, dialog buttons and the sign-in tabs (`rounded-[var(--radius-control)]`). It is the same in both themes, so it is declared only in `:root`.
- **CSS variables:** every `var(--…)` in `src/` must be declared; `tests/unit/css-variables.test.ts` checks this, because an undefined variable silently drops the whole style.

## Components and helpers

| What | Where | Use |
|---|---|---|
| Card classes | `src/lib/ui-classes.ts` | `formCardClassName` |
| Shared buttons | `src/components/form/button.tsx` | `Button` (`xs` 28px / `md` 44px / `lg` 48px; variants primary, secondary, ghost, danger, dangerSolid) |
| Shared selects | `src/components/form/select.tsx` | `Select` (same height tokens; chrome from global `select` styles; not phone country picker) |
| Shared inputs | `src/components/form/input.tsx` | `Input` (same height tokens; plain `<input>` only, not textarea / PhoneInput) |
| Text and password fields | `src/components/form-fields.tsx` | Labelled inputs with native validation messages |
| Dialog | `src/components/modal-dialog.tsx` | Focus trap, Escape and overlay close; give it `labelledBy` or `label` |
| Confirmation | `src/components/confirm-dialog.tsx` | Destructive or irreversible actions |
| 404 and error screens | `src/components/status-screen.tsx`, `error-screen.tsx` | Centred message with a primary and a secondary action |
| Loading | `src/components/preloader.tsx` | `role="status"` spinner with a label |
| Toasts | `src/components/app-toaster.tsx` | `sonner`, top right, 3.5 seconds, with a close button |
| Header and footer | `src/components/site-header.tsx`, `site-header-marketing.tsx`, `site-footer.tsx` | One per layout |
| Theme and language | `theme-toggle.tsx`, `language-switcher.tsx` | In the header |

## Accessibility rules

- Every page has exactly one `<main {...mainContentProps} …>` (`src/lib/main-content.ts`); the skip link jumps to it (#227).
- Every field has a visible label; icon buttons have an `aria-label`.
- A button that shows text or initials must contain that visible text in its accessible name (WCAG 2.5.3); see the profile photo button.
- Keyboard focus is always visible: use the ring classes above, never `outline-none` without a replacement.
- Decorative motion respects `prefers-reduced-motion` (`globals.css`).
- Layout is checked at 360 to 1280px in both languages and both themes (`e2e/header-narrow.spec.ts`).

## Adding to the design

1. Use an existing variable or component. If none fits, add a variable to both `:root` and `.dark` in `globals.css`.
2. Add the variable to the tables above and its contrast pair to `tests/unit/theme-contrast.test.ts`.
3. Add new text to both `src/lib/i18n/en.ts` and `uk.ts`.
4. Check the page in both themes and both languages at about 390 and 1280px.
