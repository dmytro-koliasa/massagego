"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
import type { FreeTimeSubscriptionDto } from "@/lib/free-time-subscriptions.server";

/** The client's active free-time subscriptions, with "Switch off" (#386). */
export function FreeTimeSubscriptionsList() {
  const { t, locale } = useLanguage();
  const [items, setItems] = useState<FreeTimeSubscriptionDto[] | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/client/free-time-subscriptions")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { subscriptions?: FreeTimeSubscriptionDto[] } | null) => {
        if (!cancelled) setItems(body?.subscriptions ?? []);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function switchOff(id: string) {
    if (pendingId) return;
    setPendingId(id);
    try {
      const response = await fetch(`/api/client/free-time-subscriptions/${encodeURIComponent(id)}/off`, {
        method: "POST",
      });
      if (!response.ok) {
        toast.error(t.freeTimeError);
        return;
      }
      setItems((list) => (list ?? []).filter((item) => item.id !== id));
      toast.success(t.freeTimeSwitchedOff);
    } catch {
      toast.error(t.freeTimeError);
    } finally {
      setPendingId(null);
    }
  }

  if (items === null) return null;
  const format = (iso: string, zone: string) =>
    new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeZone: zone }).format(
      new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso),
    );

  return (
    <section id="free-time-subscriptions" className="mt-8 scroll-mt-24" aria-labelledby="free-time-list-title">
      <h3 id="free-time-list-title" className="text-lg font-semibold">
        {t.freeTimeListTitle}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t.freeTimeListEmpty}</p>
      ) : (
        <ul className="mt-3 grid gap-3">
          {items.map((item) => (
            <li
              key={item.id}
              data-testid="free-time-row"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-surface-border p-3"
            >
              <div className="text-sm">
                {item.masseurSlug ? (
                  <Link className="font-medium underline" href={`/client/masseur/${encodeURIComponent(item.masseurSlug)}`}>
                    {item.masseurName}
                  </Link>
                ) : (
                  <span className="font-medium">{item.masseurName}</span>
                )}
                <p className="text-muted">
                  {t.freeTimeRow
                    .replace("{from}", format(item.dateFrom, "UTC"))
                    .replace("{to}", format(item.dateTo, "UTC"))
                    .replace("{fromHour}", String(item.fromHour))
                    .replace("{toHour}", String(item.toHour))
                    .replace("{zone}", item.timeZone)
                    .replace("{until}", format(item.expiresAt, item.timeZone))}
                </p>
              </div>
              <button
                type="button"
                disabled={pendingId === item.id}
                onClick={() => void switchOff(item.id)}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-surface-border px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60"
              >
                {t.freeTimeSwitchOff}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
