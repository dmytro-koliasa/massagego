"use client";

import { useLanguage } from "@/components/language-provider";
import type { Dictionary } from "@/lib/i18n";
import type { ProfessionLabelId } from "@/lib/profession-labels";

export function professionLabelText(
  t: Dictionary,
  label: ProfessionLabelId,
): string {
  switch (label) {
    case "masseur":
      return t.professionMasseur;
    case "rehabilitation_specialist":
      return t.professionRehabilitation;
    case "physiotherapist":
      return t.professionPhysiotherapist;
    case "manual_therapist":
      return t.professionManualTherapist;
    case "osteopath":
      return t.professionOsteopath;
  }
}

function ProfessionIcon({
  label,
  large = false,
}: {
  label: ProfessionLabelId;
  large?: boolean;
}) {
  const px = large ? 18 : 16;
  const common = {
    width: px,
    height: px,
    viewBox: "0 0 16 16",
    fill: "none",
    "aria-hidden": true as const,
    className: large ? "size-[1.125rem] shrink-0" : "size-4 shrink-0",
  };
  switch (label) {
    case "masseur":
      return (
        <svg {...common}>
          <circle cx="8" cy="4.2" r="1.7" stroke="currentColor" strokeWidth="1.2" />
          <path
            d="M4.2 13.2v-1.4A2.6 2.6 0 0 1 6.8 9.2h2.4a2.6 2.6 0 0 1 2.6 2.6v1.4"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "rehabilitation_specialist":
      return (
        <svg {...common}>
          <path
            d="M3 11.5c2.2-3.2 4.2-4.6 6.2-4.2 1.4.3 2.4 1.4 3.8 3.2"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M10.2 6.2 13 7.4 11.6 10"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "physiotherapist":
      return (
        <svg {...common}>
          <circle cx="6.2" cy="3.4" r="1.3" stroke="currentColor" strokeWidth="1.2" />
          <path
            d="M6.2 5v3.2L4 12.2M6.2 8.2 9.4 6.4 12 4.2M6.2 8.2 9 12.2"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "manual_therapist":
      return (
        <svg {...common}>
          <path
            d="M3.2 8.2c0-1.4 1-2.4 2.2-2.4.8 0 1.4.4 1.8 1V4.6c0-.8.6-1.4 1.4-1.4s1.4.6 1.4 1.4v2.2c.4-.3.8-.4 1.2-.4 1 0 1.6.8 1.6 1.8v3.2a2.6 2.6 0 0 1-2.6 2.6H6.4A3.2 3.2 0 0 1 3.2 10V8.2Z"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "osteopath":
      return (
        <svg {...common}>
          <path
            d="M8 2.4v11.2M6.2 4.4h3.6M5.6 7.2h4.8M6.2 10h3.6M6.8 12.6h2.4"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

/**
 * Profession labels (#285). The grid shows the first label and "+N".
 * Both masseur pages show every label.
 */
export function ProfessionLabels({
  labels,
  compact = false,
  emphasis = false,
}: {
  labels: readonly ProfessionLabelId[];
  compact?: boolean;
  emphasis?: boolean;
}) {
  const { t } = useLanguage();
  if (labels.length === 0) return null;
  const shown = compact ? labels.slice(0, 1) : labels;
  const extra = labels.length - shown.length;
  const text = emphasis
    ? "text-base font-semibold text-foreground"
    : "text-sm text-muted";
  return (
    <ul>
      {shown.map((label) => (
        <li key={label} className={`mt-1 flex items-center gap-1.5 text-left ${text}`}>
          <ProfessionIcon label={label} large={emphasis} />
          <span>{professionLabelText(t, label)}</span>
          {extra > 0 ? <span>+{extra}</span> : null}
        </li>
      ))}
    </ul>
  );
}
