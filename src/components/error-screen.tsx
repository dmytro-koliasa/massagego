"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import {
  StatusScreen,
  statusPrimaryClass,
  statusSecondaryClass,
} from "@/components/status-screen";

/** Route error boundary content (#226). Never renders the thrown value. */
export function ErrorScreen({
  retry,
  backHref,
  backLabel,
}: {
  retry: () => void;
  backHref: string;
  backLabel: string;
}) {
  const { t } = useLanguage();

  return (
    <StatusScreen title={t.errorTitle} message={t.errorText}>
      <button type="button" className={statusPrimaryClass} onClick={retry}>
        {t.errorRetry}
      </button>
      <Link href={backHref} className={statusSecondaryClass}>
        {backLabel}
      </Link>
    </StatusScreen>
  );
}
