"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Dictionary, Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/routing";

export type LanguageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Dictionary;
};

export const LanguageContext = createContext<LanguageContextValue | null>(null);

const LOCALE_STORAGE_KEY = "serein-locale";
const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function applyLocale(locale: Locale) {
  document.documentElement.lang = locale === "uk" ? "uk" : "en";
}

function persistLocale(locale: Locale) {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  document.cookie = `${LOCALE_STORAGE_KEY}=${locale};path=/;max-age=${LOCALE_COOKIE_MAX_AGE};samesite=lax`;
}

function readStoredLocale(fallback: Locale): Locale {
  const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  return isLocale(stored) ? stored : fallback;
}

let currentLocale: Locale = DEFAULT_LOCALE;
let hydrated = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function hydrateFromStorage(fallback: Locale) {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  currentLocale = readStoredLocale(fallback);
  applyLocale(currentLocale);
  persistLocale(currentLocale);
}

export function writeLocale(locale: Locale) {
  currentLocale = locale;
  applyLocale(locale);
  persistLocale(locale);
  emit();
}

export function getCurrentLocale() {
  return currentLocale;
}

export function subscribeLocale(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}

/** Persist locale for portals after a marketing URL switch (#272). */
export function persistLanguagePreference(locale: Locale) {
  if (typeof window === "undefined") return;
  writeLocale(locale);
}

export function useSetLocale() {
  return useCallback((next: Locale) => {
    writeLocale(next);
  }, []);
}

export function MarketingLanguageTree({
  children,
  initialLocale,
  dictionary,
}: {
  children: ReactNode;
  initialLocale: Locale;
  dictionary: Dictionary;
}) {
  const setLocale = useSetLocale();
  const value = useMemo(
    () => ({
      locale: initialLocale,
      setLocale,
      t: dictionary,
    }),
    [dictionary, initialLocale, setLocale],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useStorageLocale(initialLocale: Locale): Locale {
  return useSyncExternalStore(
    (listener) => {
      hydrateFromStorage(initialLocale);
      return subscribeLocale(listener);
    },
    () => {
      hydrateFromStorage(initialLocale);
      return getCurrentLocale();
    },
    () => initialLocale,
  );
}

export { DEFAULT_LOCALE };
