/** Date and time of a review, on the masseur's clock, in the interface language. */
export function formatReviewDateTime(
  iso: string,
  locale: "en" | "uk",
  timeZone: string,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
