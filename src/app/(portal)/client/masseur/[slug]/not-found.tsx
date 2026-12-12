"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";
import { CLIENT_MASSEURS_FOCUS_ID } from "@/lib/catalog-url";

/** Missing masseur booking page (#226); keeps the client portal shell. */
export default function ClientMasseurNotFound() {
  const { t } = useLanguage();

  return (
    <StatusScreen
      title={t.masseurNotFoundTitle}
      message={t.masseurNotFoundText}
    >
      <Link
        href={`/client/dashboard?focus=${encodeURIComponent(CLIENT_MASSEURS_FOCUS_ID)}`}
        scroll={false}
        className={statusPrimaryClass}
      >
        {t.masseurNotFoundAction}
      </Link>
    </StatusScreen>
  );
}
