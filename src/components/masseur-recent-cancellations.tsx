"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SCHEDULE_CHANGED_EVENT } from "@/components/masseur-today-section";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
import { MASSEUR_SECTION_STATUS_CLASS } from "@/components/masseur-ui";
import { Preloader } from "@/components/preloader";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { formatSlotDateTime } from "@/lib/calendar-time";
import { displayBookingClientName } from "@/lib/deleted-user";
import { resolveTimeZone } from "@/lib/masseur-time";
import type { RecentCancellationDto } from "@/lib/last-cancellation";

type Props = {
  timeZone?: string | null;
};

export function MasseurRecentCancellations({ timeZone }: Props) {
  const { t, locale } = useLanguage();
  const [rows, setRows] = useState<RecentCancellationDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const zone = resolveTimeZone(timeZone);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const onChange = () => setReload((count) => count + 1);
    window.addEventListener(SCHEDULE_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(SCHEDULE_CHANGED_EVENT, onChange);
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch("/api/masseur/cancellations", {
          cache: "no-store",
        });
        if (cancelled) return;
        if (!response.ok) {
          toast.error(t.recentCancellationsLoadError);
          setRows([]);
          return;
        }
        const data = (await response.json()) as {
          cancellations?: RecentCancellationDto[];
        };
        if (cancelled) return;
        setRows(data.cancellations ?? []);
      } catch {
        if (!cancelled) {
          toast.error(t.recentCancellationsLoadError);
          setRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reload, t.recentCancellationsLoadError]);

  function reasonLabel(row: RecentCancellationDto) {
    const key = `cancelReason_${row.reason}` as keyof typeof t;
    const label =
      typeof t[key] === "string" ? (t[key] as string) : row.reason;
    if (row.reason === "other" && row.reasonText?.trim()) {
      return `${label}: ${row.reasonText.trim()}`;
    }
    return label;
  }

  return (
    <SectionCard className="mt-10">
      <div className="mb-4 text-left">
        <SectionTitle>{t.recentCancellationsTitle}</SectionTitle>
        <p className="mt-2 text-sm text-muted">{t.recentCancellationsSupport}</p>
      </div>

      {loading ? (
        <Preloader />
      ) : !rows || rows.length === 0 ? (
        <p className={MASSEUR_SECTION_STATUS_CLASS}>
          {t.recentCancellationsEmpty}
        </p>
      ) : (
        <ul className="divide-y divide-surface-border">
          {rows.map((row) => (
            <li key={row.id} className="first:pt-0 last:pb-0">
              <Link
                href={`/masseur/dashboard?slot=${encodeURIComponent(row.slotStart)}`}
                scroll={false}
                className="block rounded-lg py-3 text-left transition hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                aria-label={t.recentCancellationsOpenSlot.replaceAll(
                  "{when}",
                  formatSlotDateTime(row.slotStart, locale, zone),
                )}
              >
                <p className="text-sm font-medium text-foreground">
                  {formatSlotDateTime(row.slotStart, locale, zone)}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  {displayBookingClientName(
                    row.clientName,
                    locale === "uk" ? "uk" : "en",
                  )}
                  {" · "}
                  {reasonLabel(row)}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {t.recentCancellationsCancelledAt.replaceAll(
                    "{when}",
                    new Intl.DateTimeFormat(
                      locale === "uk" ? "uk-UA" : "en-GB",
                      {
                        timeZone: zone,
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      },
                    ).format(new Date(row.cancelledAt)),
                  )}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
