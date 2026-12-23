"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/form/button";
import { CancelBookingDialog, cutoffPassedMessage, thaiNeighborCutoffMessage } from "@/components/cancel-booking-dialog";
import { showPersistentThaiHint } from "@/lib/thai-hints";
import { notifyBookingsChanged } from "@/lib/booking-events";
import { ReportUserDialog } from "@/components/report-user-dialog";
import { SocialLinksRow } from "@/components/social-links-row";
import { ClientTags } from "@/components/masseur-availability-calendar/client-tags";
import { servicePlaceLabel } from "@/components/service-place-labels";
import { useLanguage } from "@/components/language-provider";
import { formatDeletedUserLabel } from "@/lib/deleted-user";
import { getCommunicationLanguageLabel } from "@/lib/communication-languages";
import { getMassageTypeLabel } from "@/lib/massage-types";
import { portalRequestHeaders, type PublicPortal } from "@/lib/portals";
import { isServicePlaceId } from "@/lib/service-places";
import { buildRebookHref } from "@/lib/rebook";
import { formatHourRange } from "@/lib/calendar-time";
import { CLIENT_FIND_HREF, clientSessionsHref } from "@/lib/client-sections";
import type { SessionDetails } from "@/lib/session-details";
import type { ClientCancelReasonKey } from "@/lib/client-booking-rules";

type Props = { id: string; portal: PublicPortal; onClose?: () => void; onChanged?: () => void; onClientCancel?: (session: SessionDetails) => void; onMasseurResolve?: (choice: "available" | "unavailable") => void | Promise<void>; onReport?: () => void };
export function SessionDetailsCard({ id, portal, onClose, onChanged, onClientCancel, onMasseurResolve, onReport }: Props) {
  const { t, locale } = useLanguage();
  const [data, setData] = useState<SessionDetails | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable" | "offline">("loading");
  const [now, setNow] = useState(0);
  const [offset, setOffset] = useState(0);
  const [deviceZone, setDeviceZone] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(id)}`, { headers: portalRequestHeaders(portal), cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (current !== sequence.current) return;
      if (response.status === 404 || response.status === 401 || response.status === 403) { setData(null); setState("unavailable"); return; }
      if (!response.ok) throw new Error("unavailable");
      const result = await response.json() as { session: SessionDetails };
      if (current !== sequence.current) return;
      setData(result.session); setOffset(Date.parse(result.session.serverNow) - Date.now()); setNow(Date.now()); setState("ready");
    } catch { if (current === sequence.current) setState("offline"); }
  }, [id, portal]);
  useEffect(() => {
    let alive = true;
    const counter = sequence;
    queueMicrotask(() => { if (alive) { setDeviceZone(Intl.DateTimeFormat().resolvedOptions().timeZone || null); void refresh(); } });
    const poll = window.setInterval(() => void refresh(), 60000);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const focus = () => { if (document.visibilityState === "visible") { setDeviceZone(Intl.DateTimeFormat().resolvedOptions().timeZone || null); void refresh(); } };
    document.addEventListener("visibilitychange", focus);
    return () => { alive = false; counter.current++; window.clearInterval(poll); window.clearInterval(tick); document.removeEventListener("visibilitychange", focus); };
  }, [refresh]);
  const effectiveNow = now + offset;
  const active = !!data && data.status !== "cancelled" && effectiveNow < Date.parse(data.end);
  const status = !data ? null : data.status === "cancelled" ? "cancelled" : effectiveNow < Date.parse(data.start) ? "upcoming" : effectiveNow < Date.parse(data.end) ? "ongoing" : "completed";
  const when = (iso: string, zone: string) => new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(new Date(iso));
  const displayName = (name: string | null, deleted: boolean) => deleted ? formatDeletedUserLabel(locale) : name?.trim() || t.sessionDetailUnspecified;
  const languages = (items: SessionDetails["clientLanguages"]) => items.length ? items.map(value => getCommunicationLanguageLabel(value, locale)).join(", ") : t.sessionDetailUnspecified;
  async function cancelClient(input: { cancelReason: ClientCancelReasonKey; cancelReasonText: string }) {
    setPending(true);
    try {
      const response = await fetch("/api/bookings/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId: id, ...input }) });
      const result = await response.json().catch(() => null) as { error?: string; message?: string; masseurPhone?: string | null; neighborHint?: { type: string; masseurPhone?: string | null } } | null;
      if (!response.ok) {
        if (result?.error === "CANCEL_CUTOFF_PASSED") toast.error(cutoffPassedMessage(result.masseurPhone ?? data?.contact?.phone ?? null, t));
        else if (response.status === 429) toast.error(result?.message || t.authRateLimited.replace("{n}", "1"));
        else toast.error(t.bookingCancelError);
        await refresh(); return;
      }
      toast.success(t.bookingCancelSuccess);
      const hint = result?.neighborHint;
      if (hint?.type === "thai_cutoff") showPersistentThaiHint(thaiNeighborCutoffMessage(hint.masseurPhone ?? data?.contact?.phone ?? null, t));
      else if (hint?.type === "thai_neighbor") showPersistentThaiHint(t.bookingThaiCancelNeighborHint);
      else if (hint?.type === "home_visit_neighbor") showPersistentThaiHint(t.bookingHomeVisitCancelNeighborHint);
      else if (hint?.type === "home_visit_cutoff") {
        const phone = hint.masseurPhone ?? data?.contact?.phone;
        showPersistentThaiHint(phone ? t.bookingHomeVisitNeighborCutoffWithPhone.replace("{phone}", phone) : t.bookingHomeVisitNeighborCutoff);
      }
      notifyBookingsChanged(); setCancelOpen(false); await refresh(); onChanged?.();
    } catch { toast.error(t.bookingError); } finally { setPending(false); }
  }
  async function resolveMasseur(choice: "available" | "unavailable") {
    if (!data) return;
    if (onMasseurResolve) {
      setPending(true);
      try { await onMasseurResolve(choice); } finally { setPending(false); }
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/masseur/bookings/resolve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId: id, slotStart: data.start, availability: choice }) });
      if (!response.ok) { toast.error(t.availabilityBookedResolveError); await refresh(); return; }
      toast.success(choice === "available" ? t.availabilityBookedResolveSuccessAvailable : t.availabilityBookedResolveSuccessUnavailable); await refresh(); onChanged?.();
    } catch { toast.error(t.availabilityBookedResolveError); } finally { setPending(false); }
  }
  if (state === "loading" && !data) return <p role="status">{t.authPleaseWait}</p>;
  if (state === "unavailable") return <div><p>{t.sessionDetailUnavailable}</p>{portal === "client" && !onClose && <Link className="underline" href={clientSessionsHref()}>{t.sessionBackToSessions}</Link>}{onClose && <Button onClick={onClose}>{t.sessionActionsClose}</Button>}</div>;
  if (!data) return <div><p role="alert">{t.sessionDetailRefreshError}</p><Button onClick={() => void refresh()}>{t.sessionDetailRetry}</Button></div>;
  const allowPrivate = state === "ready" && active;
  const reasonKey = `cancelReason_${data.cancelReason}` as keyof typeof t;
  const reason = data.cancelReason && typeof t[reasonKey] === "string" ? t[reasonKey] : null;
  const statusLabel = status === "upcoming" ? t.sessionDetailUpcoming : status === "ongoing" ? t.sessionDetailOngoing : status === "completed" ? t.sessionDetailCompleted : t.sessionDetailCancelled;
  return <div className="space-y-3 text-sm">
    <h2 id="session-details-title" className="text-lg font-semibold">{t.sessionDetailTitle}</h2>
    {state === "offline" && <p role="alert" className="text-muted">{t.sessionDetailRefreshError} <button className="underline" onClick={() => void refresh()}>{t.sessionDetailRetry}</button></p>}
    <p><strong>{t.sessionDetailMasseurTime}:</strong> {when(data.start, data.timeZone)} – {when(data.end, data.timeZone)} ({data.timeZone})</p>
    {deviceZone && deviceZone !== new Intl.DateTimeFormat("en", { timeZone: data.timeZone }).resolvedOptions().timeZone && <p><strong>{t.sessionDetailDeviceTime}:</strong> {when(data.start, deviceZone)} – {when(data.end, deviceZone)} ({deviceZone})</p>}
    <p><strong>{t.sessionDetailClient}:</strong> {displayName(data.clientName, data.clientDeleted)}</p>
    <p><strong>{t.sessionDetailMasseur}:</strong> {displayName(data.masseurName, data.masseurDeleted)}</p>
    <p><strong>{t.sessionDetailClient} — {t.communicationLanguagesTitle}:</strong> {languages(data.clientLanguages)}</p>
    <p><strong>{t.sessionDetailMasseur} — {t.communicationLanguagesTitle}:</strong> {languages(data.masseurLanguages)}</p>
    {data.massageType && <p><strong>{t.bookingMassageType}:</strong> {getMassageTypeLabel(data.massageType, locale)}</p>}
    {isServicePlaceId(data.servicePlace) && <p><strong>{t.bookingServicePlace}:</strong> {servicePlaceLabel(t, data.servicePlace)}</p>}
    {data.servicePlace === "home_visit" ? (data.clientAddress && (portal === "client" || allowPrivate) ? <p><strong>{t.bookingClientAddress}:</strong> {data.clientAddress}</p> : null) : <p>{t.sessionDetailAddressUnknown}</p>}
    <p><strong>{t.sessionDetailStatus}:</strong> {statusLabel}</p>
    {data.cancelDeadline && status === "upcoming" && <p><strong>{t.sessionDetailCancelDeadline}:</strong> {when(data.cancelDeadline, data.timeZone)} ({data.timeZone})</p>}
    {portal === "client" && status === "upcoming" && data.cancelDeadline && effectiveNow > Date.parse(data.cancelDeadline) && <p>{t.sessionDetailDeadlinePassed}</p>}
    {data.cancelledAt && <p><strong>{t.sessionDetailCancelledAt}:</strong> {when(data.cancelledAt, data.timeZone)}</p>}
    {data.cancelledBy && <p><strong>{t.sessionDetailCancelledBy}:</strong> {data.cancelledBy === "client" ? t.sessionDetailClient : t.sessionDetailMasseur}</p>}
    {reason && <p><strong>{t.sessionDetailReason}:</strong> {reason}{data.cancelReasonText ? `: ${data.cancelReasonText}` : ""}</p>}
    {data.note && <p className="[overflow-wrap:anywhere]"><strong>{t.bookingNote}:</strong> {data.note}</p>}
    {allowPrivate && data.contact && <div>{data.contact.phone && <p><strong>{portal === "client" ? t.sessionDetailMasseurPhone : t.availabilityBookClientPhone}:</strong> {data.contact.phone} {data.contact.phoneConfirmed ? `✓ ${t.phoneConfirmedBadge}` : ""}</p>}<SocialLinksRow mode="linked" links={data.contact.socialLinks} showHeading={false} /></div>}
    {portal === "masseur" && data.clientId && <ClientTags clientId={data.clientId} t={t} />}
    <div className="flex flex-col gap-2 pt-2">
      {data.profileHref && <Link className="underline" href={data.profileHref}>{t.sessionDetailViewProfile}</Link>}
      {portal === "client" && data.profileHref && (status === "completed" || status === "cancelled") && <Link className="underline" href={buildRebookHref(data.profileHref, { massageType: data.massageType, servicePlace: data.servicePlace })}>{t.sessionRebook}</Link>}
      {portal === "client" && !data.profileHref && (status === "completed" || status === "cancelled") && <><p className="text-muted">{t.sessionProfileUnavailable}</p><Link className="underline" href={CLIENT_FIND_HREF}>{t.sessionFindMasseur}</Link></>}
      {portal === "client" && !onClose && <Link className="underline" href={clientSessionsHref(status === "cancelled" ? "cancelled" : "calendar")}>{t.sessionBackToSessions}</Link>}
      {portal === "client" && state === "ready" && data.canReschedule && status === "upcoming" && (!data.cancelDeadline || effectiveNow <= Date.parse(data.cancelDeadline)) && <Link className="inline-flex min-h-11 items-center underline" href={`/client/sessions/${encodeURIComponent(data.id)}/reschedule`}>{t.sessionReschedule}</Link>}
      {state === "ready" && status === "upcoming" && data.calendarRuns.length > 0 && <div className="flex flex-col gap-1" data-testid="calendar-export">
        <a className="inline-flex min-h-11 items-center underline" href={`/api/bookings/${encodeURIComponent(data.id)}/calendar.ics?portal=${portal}`} download="massage-session.ics">{t.sessionAddToCalendar}</a>
        <p className="text-sm text-muted">{t.sessionCalendarWhole.replace("{ranges}", data.calendarRuns.map((run) => { const hours = formatHourRange(new Date(run.start), new Date(run.end), locale, data.timeZone); return `${new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { timeZone: data.timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(run.start))}, ${hours.start}–${hours.end}`; }).join("; "))}</p>
        <p className="text-sm text-muted">{t.sessionCalendarNote}</p>
      </div>}
      {state === "ready" && data.canComplain && <Button variant="secondary" onClick={() => onReport ? onReport() : setReportOpen(true)}>{t.complaintReportAction}</Button>}
      {state === "ready" && data.canCancel && status === "upcoming" && (portal !== "client" || !data.cancelDeadline || effectiveNow <= Date.parse(data.cancelDeadline)) && (portal === "client" ? <Button disabled={pending || (data.cancelDeadline ? effectiveNow > Date.parse(data.cancelDeadline) : false)} onClick={() => onClientCancel ? onClientCancel(data) : setCancelOpen(true)}>{t.sessionActionsCancel}</Button> : <><Button disabled={pending} onClick={() => void resolveMasseur("available")}>{t.availabilityMakeAvailable}</Button><Button variant="secondary" disabled={pending} onClick={() => void resolveMasseur("unavailable")}>{t.availabilityMakeUnavailable}</Button></>)}
      {onClose && <Button variant="ghost" onClick={onClose}>{t.sessionActionsClose}</Button>}
    </div>
    {cancelOpen && <CancelBookingDialog startIso={data.start} timeZone={data.timeZone} massageType={data.massageType} pending={pending} onClose={() => setCancelOpen(false)} onConfirm={cancelClient} />}
    <ReportUserDialog bookingId={id} portal={portal} open={reportOpen} onClose={() => setReportOpen(false)} />
  </div>;
}

