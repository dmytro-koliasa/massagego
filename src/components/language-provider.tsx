"use client";

import { useMemo, type ReactNode } from "react";
import { dictionaries, type Locale } from "@/lib/i18n";
import {
  DEFAULT_LOCALE,
  LanguageContext,
  persistLanguagePreference,
  useLanguage,
  useSetLocale,
  useStorageLocale,
} from "@/components/language-shared";

export { persistLanguagePreference, useLanguage };

/**
 * Portal language provider — loads both dictionaries (needed for client locale
 * switches). Marketing uses `MarketingLanguageProvider` instead (#302 A2).
 */
export function LanguageProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: ReactNode;
  initialLocale?: Locale;
  /** Kept for call-site compat; marketing no longer uses this entry. */
  syncFrom?: "storage" | "prop";
}) {
  const locale = useStorageLocale(initialLocale);
  const setLocale = useSetLocale();
  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: dictionaries[locale],
    }),
    [locale, setLocale],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}
