import { Manrope, Unbounded } from "next/font/google";
import { MarketingLanguageProvider } from "@/components/language-provider-marketing";
import { LanguageProvider } from "@/components/language-provider";
import { ThemeProvider } from "@/components/theme-provider";
import type { Dictionary, Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/routing";
import { HOME_SCROLL_LOCK_CLASS } from "@/lib/home-media";
import {
  THEME_STORAGE_KEY,
  type Theme,
} from "@/lib/theme-prefs";

/** Variable fonts → fewer files than discrete weight lists (#302 C7). */
export const displayFont = Unbounded({
  variable: "--font-display-family",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const sansFont = Manrope({
  variable: "--font-sans-family",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export { HOME_SCROLL_LOCK_CLASS };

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
  dictionary,
  initialTheme = "light",
}: {
  children: React.ReactNode;
  locale: Locale;
  /** Current-locale dictionary from the server — avoids shipping both en+uk (#302 A2). */
  dictionary: Dictionary;
  initialTheme?: Theme;
}) {
  return (
    <ThemeProvider initialTheme={initialTheme}>
      <MarketingLanguageProvider
        initialLocale={locale}
        dictionary={dictionary}
      >
        {children}
      </MarketingLanguageProvider>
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
      <LanguageProvider initialLocale={initialLocale}>
        {children}
      </LanguageProvider>
    </ThemeProvider>
  );
}
