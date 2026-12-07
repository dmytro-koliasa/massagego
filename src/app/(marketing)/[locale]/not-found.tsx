"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";
import { localizeMarketingPath } from "@/lib/i18n/routing";

/** Marketing 404 inside the locale tree (#272) — copy follows the URL locale. */
export default function MarketingNotFound() {
  const { t, locale } = useLanguage();

  return (
    <StatusScreen
      eyebrow="MassageGo"
      title={t.notFoundTitle}
      message={t.notFoundText}
    >
      <Link
        href={localizeMarketingPath("/", locale)}
        className={statusPrimaryClass}
      >
        {t.statusHomeLink}
      </Link>
    </StatusScreen>
  );
}
