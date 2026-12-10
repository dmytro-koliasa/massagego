/**
 * Header / burger layout breakpoint.
 * Mobile (burger) is ≤991px inclusive; desktop chrome starts at 992px.
 * Tailwind: `nav:` / `max-nav:` via `--breakpoint-nav` in globals.css.
 */
export const MOBILE_MAX_PX = 991;
export const DESKTOP_MIN_PX = MOBILE_MAX_PX + 1;
export const DESKTOP_MEDIA_QUERY = `(min-width: ${DESKTOP_MIN_PX}px)`;
