"use client";

import { useSyncExternalStore } from "react";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";
import { dictionaries } from "@/lib/i18n";
import { THEME_STORAGE_KEY } from "@/lib/theme-prefs";
import "./globals.css";

const subscribe = () => () => {};

function useCookie(name: string) {
  return useSyncExternalStore(
    subscribe,
    () =>
      document.cookie
        .split("; ")
        .find((part) => part.startsWith(`${name}=`))
        ?.slice(name.length + 1),
    () => undefined,
  );
}

/**
 * Replaces the root layout when it fails (#226), so it has no providers and
 * reads the language and theme cookies itself.
 */
export default function GlobalError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const raw = useCookie("serein-locale");
  const locale = raw === "en" ? "en" : "uk";
  const dark = useCookie(THEME_STORAGE_KEY) === "dark";
  const t = dictionaries[locale];

  return (
    <html
      lang={locale}
      className={`h-full antialiased${dark ? " dark" : ""}`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground">
        <title>{t.errorTitle}</title>
        <StatusScreen title={t.errorTitle} message={t.errorText}>
          <button type="button" className={statusPrimaryClass} onClick={retry}>
            {t.errorRetry}
          </button>
        </StatusScreen>
      </body>
    </html>
  );
}
