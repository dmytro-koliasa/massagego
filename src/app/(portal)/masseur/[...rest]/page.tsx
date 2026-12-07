import { notFound } from "next/navigation";

/** Unmatched nested /masseur portal URLs → portal not-found. */
export default function MasseurUnmatched() {
  notFound();
}
