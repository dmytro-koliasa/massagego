"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/form/button";
import { useLanguage } from "@/components/language-provider";
import { ModalDialog } from "@/components/modal-dialog";
import { SessionDetailsCard } from "@/components/session-details-card";
import { CANCELLED_BOOKING_RETENTION_DAYS } from "@/lib/booking-constants";
import type { CancelledSession } from "@/lib/cancelled-sessions";

/** Cancellation history of the client; read afresh each time the tab opens (#388). */
export function ClientCancelledSessions() {
  const { t, locale } = useLanguage();
  const [sessions, setSessions] = useState<CancelledSession[] | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const response = await fetch("/api/bookings/cancelled", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error("unavailable");
      const data = await response.json() as { sessions: CancelledSession[] };
      if (current !== sequence.current) return;
      if (!Array.isArray(data.sessions)) throw new Error("invalid_response");
      setSessions(data.sessions);
      setError(false);
    } catch {
      if (current === sequence.current) setError(true);
    }
  }, []);

  useEffect(() => {
    const counter = sequence;
    queueMicrotask(() => void load());
    return () => { counter.current++; };
  }, [load]);

  const closeDialog = useCallback(() => {
    setSelected(null);
    void load();
  }, [load]);

  const days = String(CANCELLED_BOOKING_RETENTION_DAYS);
  const intl = locale === "uk" ? "uk-UA" : "en-GB";
  const range = (s: CancelledSession) => new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short", timeZone: s.timeZone }).formatRange(new Date(s.start), new Date(s.end));
  const when = (s: CancelledSession) => new Intl.DateTimeFormat(intl, { dateStyle: "medium", timeStyle: "short", timeZone: s.timeZone }).format(new Date(s.cancelledAt));
  const reasonOf = (s: CancelledSession) => {
    if (!s.cancelReason) return null;
    const label = t[`cancelReason_${s.cancelReason}` as keyof typeof t];
    const base = typeof label === "string" ? label : null;
    if (!base) return null;
    return s.cancelReasonText ? `${base}: ${s.cancelReasonText}` : base;
  };

  return <div className="space-y-4 text-left">
    <p className="text-sm text-muted">{t.cancelledHistoryNote.replace("{n}", days)}</p>
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-muted">
      <span>{t.cancelledHistoryError}</span>
      <Button size="sm" variant="secondary" onClick={() => void load()}>{t.sessionDetailRetry}</Button>
    </div>}
    {!sessions && !error && <div role="status" aria-label={t.upcomingLoading} className="h-24 animate-pulse rounded-xl bg-surface-border/30" />}
    {sessions && sessions.length === 0 && !error && <p className="text-muted">{t.cancelledHistoryEmpty.replace("{n}", days)}</p>}
    {sessions && sessions.length > 0 && <ul className="space-y-3">{sessions.map((s) => {
      const reason = reasonOf(s);
      const by = s.cancelledBy === "client" ? t.cancelledHistoryByClient : s.cancelledBy === "masseur" ? t.cancelledHistoryByMasseur : null;
      return <li key={s.id}>
        <button type="button" onClick={() => setSelected(s.id)} className="w-full rounded-xl border border-surface-border bg-background p-4 text-left transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-foreground">{s.masseurDeleted ? t.cancelledHistoryMasseurUnavailable : s.masseurName?.trim() || t.sessionDetailUnspecified}</span>
            <span className="text-sm font-medium text-muted">{t.sessionDetailCancelled}</span>
          </span>
          <span className="mt-2 block text-sm"><span className="font-medium">{t.sessionDetailMasseurTime}:</span> {range(s)} ({s.timeZone})</span>
          <span className="mt-1 block text-sm">{t.cancelledHistoryCancelledAt.replace("{when}", when(s))}{by ? ` · ${by}` : ""}</span>
          {reason && <span className="mt-1 block text-sm text-muted">{t.sessionDetailReason}: {reason}</span>}
          <span className="mt-2 block text-sm font-medium text-accent underline">{t.cancelledHistoryOpen}</span>
        </button>
      </li>;
    })}</ul>}
    <ModalDialog open={Boolean(selected)} onClose={closeDialog} label={t.sessionDetailTitle} overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" panelClassName="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-surface-border bg-background p-5 shadow-[0_24px_60px_rgba(0,0,0,0.18)]">
      {selected && <SessionDetailsCard id={selected} portal="client" onClose={closeDialog} onChanged={closeDialog} />}
    </ModalDialog>
  </div>;
}
