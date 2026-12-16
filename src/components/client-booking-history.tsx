"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/form/button";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { BOOKINGS_CHANGED_EVENT } from "@/lib/booking-events";

type Item = { id: string; createdAt: string; count: number; missing: number; masseurName: string | null; statuses: string[] };
export function ClientBookingHistory() {
  const { t, locale } = useLanguage();
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(-1);
  const [more, setMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const requestId = useRef(0);
  const load = useCallback(async (next: number) => {
    const request = ++requestId.current;
    setState("loading");
    try {
      const response = await fetch(`/api/booking-results?page=${next}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("unavailable");
      const data = await response.json() as { results: Item[]; hasMore: boolean };
      if (request !== requestId.current) return;
      setItems(current => next === 0 ? data.results : [...current, ...data.results]);
      setPage(next); setMore(data.hasMore); setState("ready");
    } catch { if (request === requestId.current) { setItems([]); setPage(-1); setState("error"); } }
  }, []);
  useEffect(() => {
    let active = true;
    const sequence = requestId;
    queueMicrotask(() => { if (active) void load(0); });
    const changed = () => void load(0);
    window.addEventListener(BOOKINGS_CHANGED_EVENT, changed);
    const visible = () => { if (document.visibilityState === "visible") void load(0); };
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; sequence.current++; window.removeEventListener(BOOKINGS_CHANGED_EVENT, changed); document.removeEventListener("visibilitychange", visible); };
  }, [load]);
  const label = (value: string) => value === "upcoming" ? t.sessionDetailUpcoming : value === "ongoing" ? t.sessionDetailOngoing : value === "completed" ? t.sessionDetailCompleted : value === "cancelled" ? t.sessionDetailCancelled : t.bookingResultsMissing;
  return <SectionCard className="mt-6 space-y-4">
    <SectionTitle>{t.bookingResultsTitle}</SectionTitle>
    {state === "error" && <div role="alert"><p>{t.sessionDetailRefreshError}</p><Button onClick={() => void load(0)}>{t.sessionDetailRetry}</Button></div>}
    {state === "loading" && <p role="status">{t.authPleaseWait}</p>}
    {state === "ready" && !items.length && <p>{t.bookingResultsEmpty}</p>}
    {items.length > 0 && <ul className="space-y-3">{items.map(item => <li key={item.id} className="border-t border-surface-border pt-3">
      <Link href={`/client/booking-results/${encodeURIComponent(item.id)}`} className="font-medium text-accent underline">
        {new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))} · {item.masseurName || t.bookingResultMasseurUnavailable}
      </Link>
      <p>{t.bookingHoursTotal}: {item.count} · {item.statuses.map(label).join(", ")}{item.missing > 0 ? ` · ${t.bookingResultsMissing}` : ""}</p>
    </li>)}</ul>}
    {state === "ready" && more && <Button variant="secondary" onClick={() => void load(page + 1)}>{t.bookingResultsMore}</Button>}
  </SectionCard>;
}
