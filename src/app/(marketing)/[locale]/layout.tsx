import { notFound } from "next/navigation";
import {
  MarketingDocumentProviders,
  documentFontClassName,
  themeInitScript,
} from "@/components/app-document-shell";
import { AppToaster } from "@/components/app-toaster";
import { NavigationPreloader } from "@/components/navigation-preloader";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeaderMarketing } from "@/components/site-header-marketing";
import { SkipLink } from "@/components/skip-link";
import { dictionaries, type Locale } from "@/lib/i18n";
import { isLocale } from "@/lib/i18n/routing";
import { serializeJsonLd, siteJsonLd } from "@/lib/seo/json-ld";
import { rootMetadata } from "@/lib/seo/public-metadata";
import "../../globals.css";

export const metadata = rootMetadata();

/**
 * Marketing root layout (#272): locale from the URL segment only.
 * Does not call cookies()/headers() so public cards can use ISR.
 */
export default async function MarketingLocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;

  const jsonLd = siteJsonLd();

  return (
    <html
      lang={locale === "uk" ? "uk" : "en"}
      suppressHydrationWarning
      className={documentFontClassName()}
      style={{ colorScheme: "light" }}
    >
      <head>
        <script
          id="serein-theme-init"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
      </head>
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground">
        <MarketingDocumentProviders
          locale={locale}
          dictionary={dictionaries[locale]}
        >
          <SkipLink />
          {jsonLd ? (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
            />
          ) : null}
          <NavigationPreloader />
          <SiteHeaderMarketing />
          {children}
          <SiteFooter />
          <AppToaster />
        </MarketingDocumentProviders>
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return [{ locale: "uk" }, { locale: "en" }];
}
