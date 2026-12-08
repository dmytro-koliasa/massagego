/**
 * Marketing / header layout breakpoint (#306).
 * Mobile is ≤767px inclusive; desktop starts at 768px — same as Tailwind `md`.
 */
export const MOBILE_MAX_PX = 767;
export const DESKTOP_MIN_PX = MOBILE_MAX_PX + 1;
export const DESKTOP_MEDIA_QUERY = `(min-width: ${DESKTOP_MIN_PX}px)`;
