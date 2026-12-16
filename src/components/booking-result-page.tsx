"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/form/button";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { servicePlaceLabel } from "@/components/service-place-labels";
import { getMassageTypeLabel } from "@/lib/massage-types";
import { isServicePlaceId } from "@/lib/service-places";
import { mainContentProps } from "@/lib/main-content";

type Session = { id: string; start: string; end: string; timeZone: string; status: "upcoming" | "ongoing" | "completed" | "cancelled"; massageType: string | null; servicePlace: string; clientAddress: string | null; cancelDeadline: string | null; masseurName: string | null; profileHref: string | null };
type Result = { createdAt: string; count: number; missing: number; sessions: Session[] };

export function BookingResultPage({ id }: { id: string }) {
  const { t, locale } = useLanguage();
  const [result, setResult] = useState<Result | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "login" | "unavailable" | "error">("loading");
  const [zone, setZone] = useState<string | null>(null);
  const sequence = useRef(0);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const request = ++sequence.current;
    try {
      const response = await fetch(`/api/booking-results/${encodeURIComponent(id)}`, { cache: "no-store", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000) });
      if (request !== sequence.current) return;
      if (response.status === 401) { setResult(null); setState("login"); return; }
      if (response.status === 403 || response.status === 404) { setResult(null); setState("unavailable"); return; }
      if (!response.ok) throw new Error("unavailable");
      const data = await response.json() as { result: Result };
      if (signal?.aborted || request !== sequence.current) return;
      setResult(data.result); setState("ready");
    } catch { if (!signal?.aborted && request === sequence.current) { setResult(null); setState("error"); } }
  }, [id]);
  useEffect(() => {
    const controller = new AbortController();
    const requestSequence = sequence;
    queueMicrotask(() => { if (!controller.signal.aborted) { setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || null); void refresh(controller.signal); } });
    const focus = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", focus);
    const poll = window.setInterval(focus, 60_000);
    return () => { controller.abort(); requestSequence.current++; window.clearInterval(poll); document.removeEventListener("visibilitychange", focus); };
  }, [refresh]);
  const format = (value: string, timeZone: string) => new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(value));
  const status = (value: Session["status"]) => value === "upcoming" ? t.sessionDetailUpcoming : value === "ongoing" ? t.sessionDetailOngoing : value === "completed" ? t.sessionDetailCompleted : t.sessionDetailCancelled;
  return <main {...mainContentProps} className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
    <Link className="underline" href="/client/dashboard#client-sessions">{t.sessionDetailBackDashboard}</Link>
    <SectionCard className="mt-6 space-y-4" aria-labelledby="booking-result-title">
      <SectionTitle id="booking-result-title">{t.bookingResultTitle}</SectionTitle>
      {state === "loading" && <p role="status">{t.authPleaseWait}</p>}
      {state === "login" && <Link className="underline" href={`/client/login?next=${encodeURIComponent(`/client/booking-results/${id}`)}`}>{t.bookingResultSignIn}</Link>}
      {state === "unavailable" && <p>{t.bookingResultsUnavailable}</p>}
      {state === "error" && <div role="alert"><p>{t.sessionDetailRefreshError}</p><Button onClick={() => void refresh()}>{t.sessionDetailRetry}</Button></div>}
      {state === "ready" && result && <>
        <p>{t.bookingHoursTotal}: {result.count}</p>
        {result.missing > 0 && <p>{t.bookingResultsMissing} ({result.missing})</p>}
        <ul className="space-y-4">{result.sessions.map(session => <li key={session.id} className="space-y-2 border-t border-surface-border pt-4">
          <p><strong>{t.sessionDetailMasseur}:</strong> {session.profileHref && session.masseurName ? <Link className="underline" href={session.profileHref}>{session.masseurName}</Link> : session.masseurName || t.bookingResultMasseurUnavailable}</p>
          <p><strong>{t.sessionDetailMasseurTime}:</strong> {format(session.start, session.timeZone)} – {format(session.end, session.timeZone)} ({session.timeZone})</p>
          {zone && zone !== new Intl.DateTimeFormat("en", { timeZone: session.timeZone }).resolvedOptions().timeZone && <p><strong>{t.sessionDetailDeviceTime}:</strong> {format(session.start, zone)} – {format(session.end, zone)} ({zone})</p>}
          <p><strong>{t.sessionDetailStatus}:</strong> {status(session.status)}</p>
          {session.massageType && <p><strong>{t.bookingMassageType}:</strong> {getMassageTypeLabel(session.massageType, locale)}</p>}
          {isServicePlaceId(session.servicePlace) && <p><strong>{t.bookingServicePlace}:</strong> {servicePlaceLabel(t, session.servicePlace)}</p>}
          {session.servicePlace === "home_visit" && session.clientAddress ? <p><strong>{t.bookingClientAddress}:</strong> {session.clientAddress}</p> : <p>{t.sessionDetailAddressUnknown}</p>}
          {session.cancelDeadline && <p><strong>{t.sessionDetailCancelDeadline}:</strong> {format(session.cancelDeadline, session.timeZone)} ({session.timeZone})</p>}
          <Link className="inline-block font-medium text-accent underline" href={`/client/sessions/${encodeURIComponent(session.id)}`}>{t.sessionDetailTitle}</Link>
        </li>)}</ul>
      </>}
    </SectionCard>
  </main>;
}
