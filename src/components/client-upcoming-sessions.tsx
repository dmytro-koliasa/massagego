"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/form/button";
import { useLanguage } from "@/components/language-provider";
import { ModalDialog } from "@/components/modal-dialog";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { SessionDetailsCard } from "@/components/session-details-card";
import { BOOKINGS_CHANGED_EVENT } from "@/lib/booking-events";
import { CLIENT_MASSEURS_FOCUS_ID } from "@/lib/catalog-url";
import { formatDeletedUserLabel } from "@/lib/deleted-user";
import { getMassageTypeLabel } from "@/lib/massage-types";

type UpcomingSession = {
  id: string;
  start: string;
  end: string;
  massageType: string | null;
  masseurName: string | null;
  masseurDeleted: boolean;
  timeZone: string;
};

export function ClientUpcomingSessions() {
  const { t, locale } = useLanguage();
  const [sessions, setSessions] = useState<UpcomingSession[] | null>(null);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [deviceZone, setDeviceZone] = useState<string | null>(null);
  const [clock, setClock] = useState(0);
  const [offset, setOffset] = useState(0);
  const sequence = useRef(0);
  const closeDialog = useCallback(() => setSelected(null), []);

  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const response = await fetch("/api/bookings/upcoming", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      if (current !== sequence.current) return;
      if (response.status === 401 || response.status === 403) setSessions(null);
      if (!response.ok) throw new Error("unavailable");
      const data = await response.json() as { serverNow: string; sessions: UpcomingSession[] };
      if (current !== sequence.current) return;
      if (!Array.isArray(data.sessions) || !Number.isFinite(Date.parse(data.serverNow))) throw new Error("invalid_response");
      setSessions(data.sessions);
      setOffset(Date.parse(data.serverNow) - Date.now());
      setClock(Date.now());
      setError(false);
    } catch {
      if (current === sequence.current) setError(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const counter = sequence;
    const update = () => {
      if (!active) return;
      setDeviceZone(Intl.DateTimeFormat().resolvedOptions().timeZone || null);
      setClock(Date.now());
      void refresh();
    };
    queueMicrotask(update);
    const timer = window.setInterval(update, 60_000);
    const visibility = () => { if (document.visibilityState === "visible") update(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener(BOOKINGS_CHANGED_EVENT, update);
    return () => {
      active = false;
      counter.current++;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener(BOOKINGS_CHANGED_EVENT, update);
    };
  }, [refresh]);

  const currentTime = clock + offset;
  const visible = (sessions ?? []).filter((session) => Date.parse(session.end) > currentTime);
  const nearest = visible[0];
  const others = visible.slice(1);
  const shown = expanded ? others : others.slice(0, 3);

  useEffect(() => {
    if (!nearest || !clock) return;
    const boundary = currentTime < Date.parse(nearest.start) ? Date.parse(nearest.start) : Date.parse(nearest.end);
    const delay = Math.max(1, Math.min(boundary - currentTime + 50, 2_147_483_647));
    const timer = window.setTimeout(() => setClock(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [nearest, clock, currentTime]);

  const formatRange = (session: UpcomingSession, zone: string) => new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: zone }).formatRange(new Date(session.start), new Date(session.end));
  const entry = (session: UpcomingSession) => {
    const name = session.masseurDeleted ? formatDeletedUserLabel(locale) : session.masseurName?.trim() || t.sessionDetailUnspecified;
    const canonicalZone = new Intl.DateTimeFormat("en", { timeZone: session.timeZone }).resolvedOptions().timeZone;
    return <button type="button" onClick={() => setSelected(session.id)} className="w-full rounded-xl border border-surface-border bg-background p-4 text-left transition hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-foreground">{name}</span>
        {currentTime >= Date.parse(session.start) && currentTime < Date.parse(session.end) && <span className="text-sm font-medium text-accent">{t.upcomingOngoing}</span>}
      </span>
      {session.massageType && <span className="mt-1 block text-sm text-muted">{getMassageTypeLabel(session.massageType, locale)}</span>}
      <span className="mt-2 block text-sm"><span className="font-medium">{t.sessionDetailMasseurTime}:</span> {formatRange(session, session.timeZone)} ({session.timeZone})</span>
      {deviceZone && deviceZone !== canonicalZone && <span className="mt-1 block text-sm"><span className="font-medium">{t.sessionDetailDeviceTime}:</span> {formatRange(session, deviceZone)} ({deviceZone})</span>}
      <span className="mt-2 block text-sm font-medium text-accent underline">{t.upcomingOpen}</span>
    </button>;
  };

  return <SectionCard className="mt-8 text-left" aria-labelledby="upcoming-sessions-title">
    <SectionTitle id="upcoming-sessions-title">{t.upcomingTitle}</SectionTitle>
    {error && <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted">
      <span>{sessions ? t.upcomingStale : t.upcomingError}</span>
      <Button size="sm" variant="secondary" onClick={() => void refresh()}>{t.sessionDetailRetry}</Button>
    </div>}
    {!sessions && !error && <div role="status" aria-label={t.upcomingLoading} className="mt-4 h-24 animate-pulse rounded-xl bg-surface-border/30" />}
    {sessions && nearest && <div className="mt-4">{entry(nearest)}</div>}
    {sessions && !nearest && !error && <div className="mt-4 space-y-4"><p className="text-muted">{t.upcomingEmpty}</p><Link href={`#${CLIENT_MASSEURS_FOCUS_ID}`} className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-accent px-4 text-sm font-medium text-accent-foreground hover:opacity-90">{t.upcomingFind}</Link></div>}
    {shown.length > 0 && <div className="mt-6"><h3 className="font-semibold">{t.upcomingOther}</h3><ul className="mt-3 space-y-3">{shown.map((session) => <li key={session.id}>{entry(session)}</li>)}</ul></div>}
    {others.length > 3 && <Button className="mt-4" variant="secondary" size="sm" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? t.upcomingShowLess : t.upcomingShowAll}</Button>}
    <ModalDialog open={Boolean(selected)} onClose={closeDialog} label={t.sessionDetailTitle} overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" panelClassName="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-surface-border bg-background p-5 shadow-[0_24px_60px_rgba(0,0,0,0.18)]">
      {selected && <SessionDetailsCard id={selected} portal="client" onClose={closeDialog} onChanged={closeDialog} />}
    </ModalDialog>
  </SectionCard>;
}
