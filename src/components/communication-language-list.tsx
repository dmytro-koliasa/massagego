"use client";

import { useId, useState } from "react";
import { BadgeListItem } from "@/components/badge-list-item";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import {
  getCommunicationLanguageLabel,
  type CommunicationLanguageValue,
} from "@/lib/communication-languages";

const MOBILE_LIMIT = 3;

export function CommunicationLanguageList({
  languages,
  compact = false,
  asSection = false,
}: {
  languages?: CommunicationLanguageValue[];
  compact?: boolean;
  asSection?: boolean;
}) {
  const { t, locale } = useLanguage();
  const headingId = useId();
  const [expanded, setExpanded] = useState(false);
  if (!languages?.length) return null;

  const remaining = languages.length - MOBILE_LIMIT;
  const badges = (
    <div className={`flex flex-wrap items-center gap-2 ${asSection ? "mt-4" : "mt-2"}`}>
      <ul aria-label={t.communicationLanguagesTitle} className="contents">
        {languages.map((id, index) => (
          <BadgeListItem
            key={id}
            variant={asSection ? "gradient" : "outline"}
            className={index >= MOBILE_LIMIT && !expanded ? "hidden md:block" : ""}
          >
            {getCommunicationLanguageLabel(id, locale)}
          </BadgeListItem>
        ))}
      </ul>
      {remaining > 0 && (
        <button
          type="button"
          className="min-h-10 min-w-10 rounded-lg px-2 text-sm font-semibold text-accent focus-visible:outline-2 focus-visible:outline-offset-2 md:hidden"
          aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? t.collapseLanguages : (
            <>
              +{remaining}
              <span className="sr-only"> {t.expandLanguages}</span>
            </>
          )}
        </button>
      )}
    </div>
  );

  if (asSection) {
    return (
      <SectionCard aria-labelledby={headingId} className="mt-8">
        <SectionTitle id={headingId}>{t.communicationLanguagesTitle}</SectionTitle>
        {badges}
      </SectionCard>
    );
  }

  return (
    <div className={compact ? "py-2" : "mt-6"}>
      <p className="text-sm font-medium text-foreground">{t.communicationLanguagesTitle}</p>
      {badges}
    </div>
  );
}
