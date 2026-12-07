"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";

/** Portal 404 for unmatched portal URLs (#226 / #272) — locale from cookie. */
export default function PortalNotFound() {
  const { t } = useLanguage();

  return (
    <StatusScreen
      eyebrow="MassageGo"
      title={t.notFoundTitle}
      message={t.notFoundText}
    >
      <Link href="/" className={statusPrimaryClass}>
        {t.statusHomeLink}
      </Link>
    </StatusScreen>
  );
}
