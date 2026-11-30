"use client";

import { usePathname } from "next/navigation";
import { ErrorScreen } from "@/components/error-screen";
import { useLanguage } from "@/components/language-provider";
import { PORTALS, portalDefaultCallback } from "@/lib/portals";

/** Errors on portal pages; the header and footer stay around it (#226). */
export default function PortalError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { t } = useLanguage();
  const segment = usePathname().split("/")[1];
  const portal = PORTALS.find((name) => name === segment) ?? "client";

  return (
    <ErrorScreen
      retry={retry}
      backHref={portalDefaultCallback(portal)}
      backLabel={t.statusDashboardLink}
    />
  );
}
