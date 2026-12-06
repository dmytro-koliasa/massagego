"use client";

import type { StarFill } from "@/lib/reviews/score";
import { starFills } from "@/lib/reviews/score";
import type { ReviewSummaryDto } from "@/lib/reviews/types";

function StarShape({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-4 w-4 ${className ?? ""}`} aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2.6l2.5 5.2 5.7.8-4.1 4 1 5.7L12 15.8 6.9 18.3l1-5.7-4.1-4 5.7-.8L12 2.6z"
      />
    </svg>
  );
}

function StarGlyph({ fill }: { fill: StarFill }) {
  return (
    <span className="relative inline-block h-4 w-4">
      <StarShape className="text-foreground/25" />
      {fill === "empty" ? null : (
        <span
          className="absolute top-0 left-0 h-full overflow-hidden"
          style={{ width: fill === "half" ? "50%" : "100%" }}
        >
          <StarShape className="text-accent" />
        </span>
      )}
    </span>
  );
}

export function StarRow({ drawing }: { drawing: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {starFills(drawing).map((fill, index) => (
        <StarGlyph key={index} fill={fill} />
      ))}
    </span>
  );
}

/** Average and count. Renders nothing when there are no reviews. */
export function ReviewSummary({ summary }: { summary: ReviewSummaryDto | null }) {
  if (!summary || summary.count < 1) return null;
  const average = summary.average.toFixed(1);
  return (
    <p className="mt-1 flex items-center gap-2 text-sm text-foreground">
      <StarRow drawing={summary.drawing} />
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
}: {
  name: string;
  value: number;
  label: string;
  onChange: (stars: number) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            value={star}
            checked={value === star}
            onChange={() => onChange(star)}
            className="sr-only"
          />
          <StarGlyph fill={value >= star ? "full" : "empty"} />
          <span className="sr-only">{star}</span>
        </label>
      ))}
    </div>
  );
}
