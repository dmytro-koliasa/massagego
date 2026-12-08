import { cookies } from "next/headers";
import {
  PortalDocumentProviders,
  documentFontClassName,
  portalPrefsInitScript,
} from "@/components/app-document-shell";
import { AppToaster } from "@/components/app-toaster";
import { AuthSessionProvider } from "@/components/auth-session-provider";
import { NavigationPreloader } from "@/components/navigation-preloader";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SkipLink } from "@/components/skip-link";
import { dictionaries } from "@/lib/i18n";
import { readLocaleCookie } from "@/lib/i18n/routing";
import { rootMetadata } from "@/lib/seo/public-metadata";
import {
  THEME_STORAGE_KEY,
  readThemeCookie,
} from "@/lib/theme-prefs";
import "../globals.css";

export const metadata = rootMetadata();

/**
 * Portal root layout (#272 / #206): may read cookies for locale/theme SSR.
 * SessionProvider only here, not on marketing. Full document load when leaving
 * marketing (separate root layout).
 */
export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const initialLocale = readLocaleCookie(
    cookieStore.get("serein-locale")?.value,
  );
  const initialTheme = readThemeCookie(
    cookieStore.get(THEME_STORAGE_KEY)?.value,
  );
  const skipLabel = dictionaries[initialLocale].skipToContent;

  return (
    <html
      lang={initialLocale === "uk" ? "uk" : "en"}
      suppressHydrationWarning
      className={`${documentFontClassName()}${
        initialTheme === "dark" ? " dark" : ""
      }`}
      style={{ colorScheme: initialTheme }}
    >
      <head>
        <script
          id="serein-prefs-init"
          dangerouslySetInnerHTML={{ __html: portalPrefsInitScript }}
        />
      </head>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground">
        <PortalDocumentProviders
          initialLocale={initialLocale}
          initialTheme={initialTheme}
        >
          <AuthSessionProvider>
            <SkipLink label={skipLabel} />
            <NavigationPreloader />
            <SiteHeader />
            {children}
            <SiteFooter />
            <AppToaster />
          </AuthSessionProvider>
        </PortalDocumentProviders>
      </body>
    </html>
  );
}
