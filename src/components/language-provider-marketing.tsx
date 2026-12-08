"use client";

import { useEffect, type ReactNode } from "react";
import type { Dictionary, Locale } from "@/lib/i18n";
import {
  applyLocale,
  MarketingLanguageTree,
  writeLocale,
} from "@/components/language-shared";

/**
 * Marketing URL locale (#302 A2): dictionary is injected from the server so this
 * module does not import both en+uk dictionaries into the client graph.
 */
export function MarketingLanguageProvider({
  children,
  initialLocale,
  dictionary,
}: {
  children: ReactNode;
  initialLocale: Locale;
  dictionary: Dictionary;
}) {
  useEffect(() => {
    applyLocale(initialLocale);
    writeLocale(initialLocale);
  }, [initialLocale]);

  return (
    <MarketingLanguageTree
      initialLocale={initialLocale}
      dictionary={dictionary}
    >
      {children}
    </MarketingLanguageTree>
  );
}
