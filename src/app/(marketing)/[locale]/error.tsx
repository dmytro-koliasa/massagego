"use client";

import { ErrorScreen } from "@/components/error-screen";
import { useLanguage } from "@/components/language-provider";

/** Errors on public pages and in the portal shell itself (#226). */
export default function RootError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { t } = useLanguage();

  return (
    <ErrorScreen retry={retry} backHref="/" backLabel={t.statusHomeLink} />
  );
}
