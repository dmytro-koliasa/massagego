"use client";

import { useId } from "react";
import { BadgeListItem } from "@/components/badge-list-item";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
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
    <SectionCard
      aria-labelledby={headingId}
      className={`mt-8${className ? ` ${className}` : ""}`}
    >
      <SectionTitle id={headingId}>{t.publicProfileTypesTitle}</SectionTitle>
      <ul className="mt-4 flex flex-wrap gap-2">
        {types.map((type) => (
          <BadgeListItem key={type}>
            {getMassageTypeLabel(type, locale)}
          </BadgeListItem>
        ))}
      </ul>
    </SectionCard>
  );
}
