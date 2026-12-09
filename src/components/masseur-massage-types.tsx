"use client";

import { useId } from "react";
import { useLanguage } from "@/components/language-provider";
import {
  getMassageTypeLabel,
  type MassageTypeValue,
} from "@/lib/massage-types";

/** Accent chip list of massage types offered by the masseur. */
export function MasseurMassageTypes({
  types,
  className = "",
}: {
  types: readonly MassageTypeValue[];
  className?: string;
}) {
  const { t, locale } = useLanguage();
  const headingId = useId();
  if (types.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className={`mt-8 rounded-2xl border border-surface-border bg-surface p-6 sm:p-8${className ? ` ${className}` : ""}`}
    >
      <h2
        id={headingId}
        className="text-xl font-bold tracking-[-0.02em] text-foreground"
      >
        {t.publicProfileTypesTitle}
      </h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {types.map((type) => (
          <li
            key={type}
            className="rounded-full border border-transparent bg-gradient-to-br from-[color-mix(in_srgb,var(--accent)_72%,white)] to-[color-mix(in_srgb,var(--accent)_78%,black)] px-3.5 py-1.5 text-sm font-semibold text-white dark:from-[color-mix(in_srgb,var(--accent)_55%,#2a1840)] dark:to-[color-mix(in_srgb,var(--accent)_22%,#0c0814)] dark:text-white/95"
          >
            {getMassageTypeLabel(type, locale)}
          </li>
        ))}
      </ul>
    </section>
  );
}
