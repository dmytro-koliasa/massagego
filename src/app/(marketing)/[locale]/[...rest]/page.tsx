import { notFound } from "next/navigation";

/**
 * Unmatched marketing URLs under a locale (#272).
 * Triggers `[locale]/not-found` so copy follows the URL language
 * (root `app/not-found` alone always defaults to Ukrainian).
 */
export default function MarketingUnmatched() {
  notFound();
}
