/** Target of the "skip to content" link (#227). */
export const MAIN_CONTENT_ID = "main-content";

/** Spread onto the single <main> of a page. */
export const mainContentProps = {
  id: MAIN_CONTENT_ID,
  tabIndex: -1,
} as const;
