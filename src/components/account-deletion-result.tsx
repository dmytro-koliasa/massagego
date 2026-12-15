"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { StatusScreen, statusPrimaryClass } from "@/components/status-screen";

export function AccountDeletionResult({ pending }: { pending: boolean }) {
  const { t } = useLanguage();
  return <StatusScreen title={t.deleteResultTitle} message={`${t.deleteResultText} ${pending ? `${t.deleteResultFilesPending} ` : ""}${t.deleteResultRetention}`}>
    <Link href="/" className={statusPrimaryClass}>{t.statusHomeLink}</Link>
  </StatusScreen>;
}
