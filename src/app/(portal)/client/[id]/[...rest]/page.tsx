import { notFound } from "next/navigation";

/**
 * Extra segments under /client/[id]/... (#226 / #272).
 * Avoids a sibling `[...rest]` clash with `[id]`; calls notFound() so
 * `client/not-found` renders with the cookie locale.
 */
export default function ClientNestedUnmatched() {
  notFound();
}
