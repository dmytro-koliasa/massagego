import { notFound } from "next/navigation";
import {
  MarketingDocumentProviders,
  documentFontClassName,
} from "@/components/app-document-shell";
import { AppToaster } from "@/components/app-toaster";
import { NavigationPreloader } from "@/components/navigation-preloader";
import { ServerInsertedScripts } from "@/components/server-inserted-scripts";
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

  const dictionary = dictionaries[locale];
  const jsonLd = siteJsonLd();
  const jsonLdText = jsonLd ? serializeJsonLd(jsonLd) : null;

  return (
    <html
      lang={locale === "uk" ? "uk" : "en"}
      suppressHydrationWarning
      className={documentFontClassName()}
      style={{ colorScheme: "light" }}
    >
      <body className="flex min-h-dvh flex-col bg-background font-sans text-foreground">
        <MarketingDocumentProviders locale={locale} dictionary={dictionary}>
          <ServerInsertedScripts jsonLd={jsonLdText} />
          <SkipLink label={dictionary.skipToContent} />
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
