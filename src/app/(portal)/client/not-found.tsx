"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";

/** A masseur profile that does not exist (#226); keeps the portal shell. */
export default function ClientNotFound() {
  const { t } = useLanguage();

  return (
    <StatusScreen
      title={t.masseurNotFoundTitle}
      message={t.masseurNotFoundText}
    >
      <Link href="/client" className={statusPrimaryClass}>
        {t.masseurNotFoundAction}
      </Link>
    </StatusScreen>
  );
}
