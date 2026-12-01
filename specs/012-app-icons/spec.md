# Spec: app icons and web manifest (#241)

## Goals

MassageGo has its own icons in the browser tab, on a phone home screen and in the web manifest, and the unused default images are gone.

## Decision (owner, 2026-12-01)

A simple monogram: a white "M" on a purple (`#7e22ce`) square, the light-theme accent colour. The owner offered no logo, so this is a placeholder that can be replaced later. Manifest: name "MassageGo", `start_url` `/`, `display: standalone`, theme `#7e22ce`, background `#f5f2f8`.

## Design

- `src/app/icon.svg` (rounded, for tabs), `src/app/favicon.ico` (16, 32, 48), `src/app/apple-icon.png` (180, full square).
- `public/icons/`: 192 and 512 icons, and a 512 maskable icon with the letter inside the safe zone.
- `src/app/manifest.ts`.
- `scripts/generate-icons.mjs` redraws all of them from one drawing using `sharp`; run it again after changing the drawing. The generated files are committed.
- Removed from `public/`: `file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`.

## Non-goals

A service worker or offline mode (the manifest only gives the home-screen icon and name), a professional logo, a different icon per theme.

## Acceptance

`tests/unit/app-icons.test.ts`: the manifest lists the icons and each file exists with the declared size; the default images are gone. `e2e/app-icons.spec.ts`: pages link the favicon, SVG icon, Apple icon and manifest, and all of them are served as images.
