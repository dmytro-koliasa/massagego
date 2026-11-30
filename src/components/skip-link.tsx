"use client";

import { useLanguage } from "@/components/language-provider";
import { MAIN_CONTENT_ID } from "@/lib/main-content";

/**
 * First Tab stop of a page (#227, WCAG 2.4.1): off screen until focused.
 * A plain anchor, so it also works before JavaScript loads.
 */
export function SkipLink() {
  const { t } = useLanguage();

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="fixed left-4 top-3 z-[110] -translate-y-[200%] rounded-lg bg-accent px-4 py-3 text-sm font-medium text-accent-foreground focus:translate-y-0"
    >
      {t.skipToContent}
    </a>
  );
}
