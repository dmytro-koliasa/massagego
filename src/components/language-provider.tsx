"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { dictionaries, type Dictionary, type Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/routing";

type LanguageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Dictionary;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const LOCALE_STORAGE_KEY = "serein-locale";
const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function applyLocale(locale: Locale) {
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

function hydrateFromStorage(fallback: Locale) {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  currentLocale = readStoredLocale(fallback);
  applyLocale(currentLocale);
  persistLocale(currentLocale);
}

function writeLocale(locale: Locale) {
  currentLocale = locale;
  applyLocale(locale);
  persistLocale(locale);
  emit();
}

function UrlLanguageProvider({
  children,
  initialLocale,
}: {
  children: React.ReactNode;
  initialLocale: Locale;
}) {
  useEffect(() => {
    applyLocale(initialLocale);
    persistLocale(initialLocale);
    currentLocale = initialLocale;
  }, [initialLocale]);

  const setLocale = useCallback((next: Locale) => {
    writeLocale(next);
  }, []);

  const value = useMemo(
    () => ({
      locale: initialLocale,
      setLocale,
      t: dictionaries[initialLocale],
    }),
    [initialLocale, setLocale],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

function StorageLanguageProvider({
  children,
  initialLocale,
}: {
  children: React.ReactNode;
  initialLocale: Locale;
}) {
  const locale = useSyncExternalStore(
    (listener) => {
      hydrateFromStorage(initialLocale);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => {
      hydrateFromStorage(initialLocale);
      return currentLocale;
    },
    () => initialLocale,
  );

  const setLocale = useCallback((next: Locale) => {
    writeLocale(next);
  }, []);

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

export function LanguageProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
  /** `prop` = URL locale wins (marketing). `storage` = portal cookie preference. */
  syncFrom = "storage",
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
  syncFrom?: "storage" | "prop";
}) {
  if (syncFrom === "prop") {
    return (
      <UrlLanguageProvider initialLocale={initialLocale}>
        {children}
      </UrlLanguageProvider>
    );
  }
  return (
    <StorageLanguageProvider initialLocale={initialLocale}>
      {children}
    </StorageLanguageProvider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return context;
}

/** Persist locale for portals after a marketing URL switch (#272). */
export function persistLanguagePreference(locale: Locale) {
  if (typeof window === "undefined") return;
  writeLocale(locale);
}
