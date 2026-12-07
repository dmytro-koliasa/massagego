import { notFound } from "next/navigation";

/** Unmatched nested /admin URLs → portal not-found. */
export default function AdminUnmatched() {
  notFound();
}
