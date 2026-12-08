import { Manrope, Unbounded } from "next/font/google";
import { LanguageProvider } from "@/components/language-provider";
import { ThemeProvider } from "@/components/theme-provider";
import type { Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/routing";
import {
  THEME_STORAGE_KEY,
  type Theme,
} from "@/lib/theme-prefs";

export const displayFont = Unbounded({
  variable: "--font-display-family",
  subsets: ["latin", "cyrillic"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

export const sansFont = Manrope({
  variable: "--font-sans-family",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

/** Class toggled on <html> to lock scroll on the home landing (no body inline style). */
export const HOME_SCROLL_LOCK_CLASS = "home-scroll-lock";

/** Client theme bootstrap only — does not set language from storage on marketing. */
export const themeInitScript = `
(() => {
  try {
    const isHome = location.pathname === "/" || location.pathname === "/en";
    if (isHome) {
      // Class + CSS (not body style) so React hydration of <body> stays clean (#302).
      document.documentElement.classList.add("${HOME_SCROLL_LOCK_CLASS}");
    }

    const storedTheme = localStorage.getItem("${THEME_STORAGE_KEY}");
    const theme =
      storedTheme === "light" || storedTheme === "dark"
        ? storedTheme
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    document.cookie = "${THEME_STORAGE_KEY}=" + theme + ";path=/;max-age=31536000;samesite=lax";
  } catch {}
})();
`;

/** Portal: theme + locale cookie/storage before paint. */
export const portalPrefsInitScript = `
(() => {
  try {
    const storedTheme = localStorage.getItem("${THEME_STORAGE_KEY}");
    const theme =
      storedTheme === "light" || storedTheme === "dark"
        ? storedTheme
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    document.cookie = "${THEME_STORAGE_KEY}=" + theme + ";path=/;max-age=31536000;samesite=lax";

    const storedLocale = localStorage.getItem("serein-locale");
    const locale = storedLocale === "uk" || storedLocale === "en" ? storedLocale : "${DEFAULT_LOCALE}";
    document.documentElement.lang = locale === "uk" ? "uk" : "en";
    document.cookie = "serein-locale=" + locale + ";path=/;max-age=31536000;samesite=lax";
  } catch {}
})();
`;

export function documentFontClassName() {
  return `${displayFont.variable} ${sansFont.variable} h-full antialiased`;
}

export function MarketingDocumentProviders({
  children,
  locale,
  initialTheme = "light",
}: {
  children: React.ReactNode;
  locale: Locale;
  initialTheme?: Theme;
}) {
  return (
    <ThemeProvider initialTheme={initialTheme}>
      <LanguageProvider initialLocale={locale} syncFrom="prop">
        {children}
      </LanguageProvider>
    </ThemeProvider>
  );
}

export function PortalDocumentProviders({
  children,
  initialLocale,
  initialTheme,
}: {
  children: React.ReactNode;
  initialLocale: Locale;
  initialTheme: Theme;
}) {
  return (
    <ThemeProvider initialTheme={initialTheme}>
      <LanguageProvider initialLocale={initialLocale} syncFrom="storage">
        {children}
      </LanguageProvider>
    </ThemeProvider>
  );
}
