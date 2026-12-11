"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";

/** Missing masseur booking page (#226); keeps the client portal shell. */
export default function ClientMasseurNotFound() {
  const { t } = useLanguage();

  return (
    <StatusScreen
      title={t.masseurNotFoundTitle}
      message={t.masseurNotFoundText}
    >
      <Link href="/client/dashboard" className={statusPrimaryClass}>
        {t.masseurNotFoundAction}
      </Link>
    </StatusScreen>
  );
}
