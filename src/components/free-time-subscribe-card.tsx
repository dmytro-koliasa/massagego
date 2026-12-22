"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import type { FreeTimeSubscriptionDto } from "@/lib/free-time-subscriptions.server";

const CONTROL =
  "min-h-11 w-full rounded-[var(--radius-control)] border border-surface-border bg-background px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";
const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] px-5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60";

/** Today in the masseur's zone: the server judges the dates there (#455). */
function todayIso(zone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
}

/** Subscribe to free time of one masseur (#386); hours are in the masseur's zone. */
export function FreeTimeSubscribeCard({
  masseurId,
  timeZone,
  homeVisitMinHours,
  offersHomeVisit,
}: {
  masseurId: string;
  timeZone: string;
  homeVisitMinHours: number;
  offersHomeVisit: boolean;
}) {
  const { t, locale } = useLanguage();
  const [current, setCurrent] = useState<FreeTimeSubscriptionDto | null>(null);
  // Until the client picks a date, both follow today in the masseur's zone.
  const [pickedFrom, setDateFrom] = useState<string | null>(null);
  const [pickedTo, setDateTo] = useState<string | null>(null);
  const today = todayIso(timeZone);
  const dateFrom = pickedFrom ?? today;
  const dateTo = pickedTo ?? today;
  const [fromHour, setFromHour] = useState(9);
  const [toHour, setToHour] = useState(18);
  const [homeVisit, setHomeVisit] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/client/free-time-subscriptions?masseurId=${encodeURIComponent(masseurId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { subscriptions?: FreeTimeSubscriptionDto[] } | null) => {
        if (!cancelled) setCurrent(body?.subscriptions?.[0] ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [masseurId]);

  const errorText = useCallback(
    (code: string | undefined) => {
      if (code === "limit_reached") return t.freeTimeLimit;
      if (code === "invalid_dates" || code === "invalid_request") return t.freeTimeInvalid;
      if (code === "not_found" || code === "home_visit_unavailable") return t.freeTimeUnavailable;
      return t.freeTimeError;
    },
    [t],
  );

  async function save() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/client/free-time-subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masseurId, dateFrom, dateTo, fromHour, toHour, homeVisit }),
      });
      const body = (await response.json().catch(() => null)) as {
        subscription?: FreeTimeSubscriptionDto;
        error?: string;
      } | null;
      if (!response.ok || !body?.subscription) {
        toast.error(errorText(body?.error));
        return;
      }
      setCurrent(body.subscription);
      toast.success(t.freeTimeSaved);
    } catch {
      toast.error(t.freeTimeError);
    } finally {
      setPending(false);
    }
  }

  async function switchOff() {
    if (pending || !current) return;
    setPending(true);
    try {
      const response = await fetch(`/api/client/free-time-subscriptions/${encodeURIComponent(current.id)}/off`, {
        method: "POST",
      });
      if (!response.ok) {
        toast.error(t.freeTimeError);
        return;
      }
      setCurrent(null);
      toast.success(t.freeTimeSwitchedOff);
    } catch {
      toast.error(t.freeTimeError);
    } finally {
      setPending(false);
    }
  }

  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const until = current
    ? new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeZone }).format(
        new Date(current.expiresAt),
      )
    : "";

  return (
    <SectionCard id="free-time-subscription" className="mt-8 scroll-mt-24">
      <div className="mb-4 text-left">
        <SectionTitle>{t.freeTimeTitle}</SectionTitle>
        <p className="mt-1 text-sm text-muted">{t.freeTimeIntro}</p>
      </div>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          {t.freeTimeDateFrom}
          <input type="date" className={CONTROL} value={dateFrom} min={today} onChange={(e) => setDateFrom(e.target.value)} required />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {t.freeTimeDateTo}
          <input type="date" className={CONTROL} value={dateTo} min={dateFrom} onChange={(e) => setDateTo(e.target.value)} required />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {t.freeTimeFromHour}
          <select className={CONTROL} value={fromHour} onChange={(e) => setFromHour(Number(e.target.value))}>
            {hours.map((hour) => (
              <option key={hour} value={hour}>{`${hour}:00`}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {t.freeTimeToHour}
          <select className={CONTROL} value={toHour} onChange={(e) => setToHour(Number(e.target.value))}>
            {hours.map((hour) => hour + 1).map((hour) => (
              <option key={hour} value={hour}>{`${hour}:00`}</option>
            ))}
          </select>
        </label>
        {offersHomeVisit ? (
          <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="size-5" checked={homeVisit} onChange={(e) => setHomeVisit(e.target.checked)} />
            {t.freeTimeHomeVisit.replace("{n}", String(homeVisitMinHours))}
          </label>
        ) : null}
        <p className="text-xs text-muted sm:col-span-2">{t.freeTimeTerm.replace("{zone}", timeZone)}</p>
        {current ? (
          <p className="text-sm font-medium sm:col-span-2" role="status">
            {t.freeTimeActiveUntil.replace("{date}", until)}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button type="submit" disabled={pending} className={`${BUTTON} bg-accent text-accent-foreground`}>
            {current ? t.freeTimeUpdate : t.freeTimeSubscribe}
          </button>
          {current ? (
            <button type="button" disabled={pending} onClick={() => void switchOff()} className={`${BUTTON} border border-surface-border`}>
              {t.freeTimeSwitchOff}
            </button>
          ) : null}
        </div>
      </form>
    </SectionCard>
  );
}
