"use client";

import Link from "next/link";
import { Button } from "@/components/form/button";
import { useLanguage } from "@/components/language-provider";
import { StatusScreen, statusSecondaryClass } from "@/components/status-screen";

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
      <Button onClick={retry}>{t.errorRetry}</Button>
      <Link href={backHref} className={statusSecondaryClass}>
        {backLabel}
      </Link>
    </StatusScreen>
  );
}
