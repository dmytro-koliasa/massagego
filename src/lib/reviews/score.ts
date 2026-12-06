/** Whole stars a client can give, and the number of stars drawn for an average. */
const REVIEW_STAR_COUNT = 5;

/** Current reviews one client may have of one masseur. */
export const REVIEW_CAP = 3;

export type StarFill = "empty" | "half" | "full";

/**
 * Nearest half for the five-star drawing.
 * 4.24 → 4, 4.25 → 4.5, 4.74 → 4.5, 4.75 → 5.
 */
export function roundAverageToHalf(average: number): number {
  if (!Number.isFinite(average)) return 0;
  const clamped = Math.min(REVIEW_STAR_COUNT, Math.max(0, average));
  return Math.round(clamped * 2) / 2;
}

/** Exact arithmetic mean, shown to one decimal. */
export function averageToOneDecimal(sum: number, count: number): number {
  if (count <= 0) return 0;
  return Math.round((sum / count) * 10) / 10;
}

export function starFills(drawing: number): StarFill[] {
  const rounded = roundAverageToHalf(drawing);
  const fills: StarFill[] = [];
  for (let star = 1; star <= REVIEW_STAR_COUNT; star += 1) {
    if (rounded >= star) fills.push("full");
    else if (rounded >= star - 0.5) fills.push("half");
    else fills.push("empty");
  }
  return fills;
}
