"use client";

import type { StarFill } from "@/lib/reviews/score";
import { starFills } from "@/lib/reviews/score";
import type { ReviewSummaryDto } from "@/lib/reviews/types";

const STAR_SIZE_DEFAULT = "size-[calc(1.8rem-1px)]";
/** Beside the review avatar — smaller than the default row. */
const STAR_SIZE_COMPACT = "size-[calc(1.8rem-5px)]";

function StarShape({
  className,
  sizeClass = STAR_SIZE_DEFAULT,
}: {
  className?: string;
  sizeClass?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${sizeClass} ${className ?? ""}`}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M12 2.6l2.5 5.2 5.7.8-4.1 4 1 5.7L12 15.8 6.9 18.3l1-5.7-4.1-4 5.7-.8L12 2.6z"
      />
    </svg>
  );
}

function StarGlyph({
  fill,
  sizeClass = STAR_SIZE_DEFAULT,
}: {
  fill: StarFill;
  sizeClass?: string;
}) {
  return (
    <span className={`relative inline-block ${sizeClass}`}>
      <StarShape sizeClass={sizeClass} className="text-foreground/25" />
      {fill === "empty" ? null : (
        <span
          className="absolute top-0 left-0 h-full overflow-hidden"
          style={{ width: fill === "half" ? "50%" : "100%" }}
        >
          <StarShape sizeClass={sizeClass} className="text-accent" />
        </span>
      )}
    </span>
  );
}

export function StarRow({
  drawing,
  compact = false,
  sizeClass: sizeClassProp,
}: {
  drawing: number;
  /** Smaller stars beside the review avatar. */
  compact?: boolean;
  /** Overrides default / compact size when set. */
  sizeClass?: string;
}) {
  const sizeClass =
    sizeClassProp ?? (compact ? STAR_SIZE_COMPACT : STAR_SIZE_DEFAULT);
  return (
    <span
      className={`inline-flex items-center ${compact || sizeClassProp ? "gap-px" : "gap-0.5"}`}
      aria-hidden="true"
    >
      {starFills(drawing).map((fill, index) => (
        <StarGlyph key={index} fill={fill} sizeClass={sizeClass} />
      ))}
    </span>
  );
}

/** Average and count. Renders nothing when there are no reviews. */
export function ReviewSummary({
  summary,
  starSizeClass,
}: {
  summary: ReviewSummaryDto | null;
  /** Optional star size override (e.g. catalog cards). */
  starSizeClass?: string;
}) {
  if (!summary || summary.count < 1) return null;
  const average = summary.average.toFixed(1);
  return (
    <p className="mt-1 flex items-center gap-2 text-sm text-foreground">
      <StarRow drawing={summary.drawing} sizeClass={starSizeClass} />
      <span className="font-medium">{average}</span>
      <span className="text-muted">({summary.count})</span>
    </p>
  );
}

export function StarInput({
  name,
  value,
  label,
  onChange,
  compact = false,
}: {
  name: string;
  value: number;
  label: string;
  onChange: (stars: number) => void;
  compact?: boolean;
}) {
  const sizeClass = compact ? STAR_SIZE_COMPACT : STAR_SIZE_DEFAULT;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`flex items-center ${compact ? "gap-px" : "gap-1"}`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className="inline-flex cursor-pointer items-center">
          <input
            type="radio"
            name={name}
            value={star}
            checked={value === star}
            onChange={() => onChange(star)}
            className="sr-only"
          />
          <StarGlyph
            fill={value >= star ? "full" : "empty"}
            sizeClass={sizeClass}
          />
          <span className="sr-only">{star}</span>
        </label>
      ))}
    </div>
  );
}
