import Link from "next/link";
import {
  documentFontClassName,
  themeInitScript,
} from "@/components/app-document-shell";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";
import { dictionaries } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/routing";
import "./globals.css";

/**
 * Global unmatched URLs with multiple root layouts (#226 / #272).
 * Must define its own html/body. Defaults to Ukrainian copy.
 */
export default function NotFound() {
  const t = dictionaries[DEFAULT_LOCALE];

  return (
    <html
      lang="uk"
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
        <StatusScreen
          eyebrow="MassageGo"
          title={t.notFoundTitle}
          message={t.notFoundText}
        >
          <Link href="/" className={statusPrimaryClass}>
            {t.statusHomeLink}
          </Link>
        </StatusScreen>
      </body>
    </html>
  );
}
