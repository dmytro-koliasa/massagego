import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/form/button";
import { useLanguage } from "@/components/language-provider";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { servicePlaceLabel } from "@/components/service-place-labels";
import { getMassageTypeLabel } from "@/lib/massage-types";
import {
  checkBooking, confirmationAddresses, groupHours,
  type BookingAttempt, type Confirmation,
} from "@/lib/booking-confirmation";

export type BookingResultState =
  | { status: "confirmed"; booking: Confirmation }
  | { status: "unknown"; booking: BookingAttempt };

function SessionDetails({ booking, addresses }: { booking: Confirmation; addresses: string[] }) {
  const { t, locale } = useLanguage();
  const places = booking.servicePlace === "home_visit" ? confirmationAddresses(booking, addresses) : [];
  const groups = groupHours(booking.slotStarts, booking.timeZone, booking.cancelCutoffHours);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="mt-4 space-y-3 [overflow-wrap:anywhere]">
      <p className="font-medium">
        {getMassageTypeLabel(booking.massageType, locale)} · {servicePlaceLabel(t, booking.servicePlace)}
      </p>
      {booking.servicePlace !== "home_visit" && <p>{t.sessionDetailAddressUnknown}</p>}
      {places.length > 1 && <p>{t.bookingConfirmAddress}</p>}
      <ul>{places.map((place, i) => <li key={i}>{place}</li>)}</ul>
      <p>{t.bookingHoursTotal}: {booking.slotStarts.length} · {booking.timeZone}</p>
      <ul className="space-y-3">
        {groups.map(({ start, end, deadline }) => (
          <li key={start.toMillis()} className="border-t border-surface-border pt-3">
            <p className="font-medium">
              {start.setLocale(locale).toFormat("d MMMM yyyy")} · {start.toFormat("HH:mm")}–{end.toFormat("HH:mm")}
            </p>
            <p className="mt-1 text-sm text-muted">
              {deadline.toMillis() < now ? t.bookingCancelExpired : (
                <>{t.bookingCancelUntil} {deadline.setLocale(locale).toFormat("d MMMM yyyy, HH:mm")}</>
              )}
            </p>
          </li>
        ))}
      </ul>
      {booking.sessions && <ul className="space-y-2">{booking.sessions.map(session => <li key={session.id}><Link className="text-accent underline" href={`/client/sessions/${encodeURIComponent(session.id)}`}>{t.sessionDetailTitle}: {new Intl.DateTimeFormat(locale === "uk" ? "uk-UA" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: booking.timeZone }).format(new Date(session.start))}</Link></li>)}</ul>}
    </div>
  );
}

function VerifyBooking({ booking, onConfirmed }: {
  booking: BookingAttempt;
  onConfirmed: (booking: Confirmation) => void;
}) {
  const { t } = useLanguage();
  const [state, setState] = useState(navigator.onLine ? "checking" : "offline");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function verify() {
      setState("checking");
      try {
        const match = await checkBooking(booking, AbortSignal.any([
          controller.signal, AbortSignal.timeout(15_000),
        ]));
        if (controller.signal.aborted) return;
        if (match) return onConfirmed(match);
      } catch {
        if (controller.signal.aborted) return;
      }
      setState(navigator.onLine ? "unknown" : "offline");
    }
    if (navigator.onLine) void verify();
    window.addEventListener("online", verify);
    return () => {
      controller.abort();
      window.removeEventListener("online", verify);
    };
  }, [booking, onConfirmed, retry]);

  return (
    <div role="status" className="mt-3 space-y-3">
      <p>{state === "checking" ? t.bookingChecking : state === "offline" ? t.bookingOffline : t.bookingResultUnknown}</p>
      {state === "unknown" && (
        <Button variant="secondary" onClick={() => setRetry(value => value + 1)}>{t.bookingCheckAgain}</Button>
      )}
    </div>
  );
}

export function BookingResult({ result, addresses, onConfirmed, onRestart }: {
  result: BookingResultState;
  addresses: string[];
  onConfirmed: (booking: Confirmation) => void;
  onRestart: () => void;
}) {
  const { t } = useLanguage();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "nearest" });
  }, [result.status]);
  return (
    <SectionCard className="mt-8 text-left" aria-labelledby="booking-result-title">
      <div ref={panel} tabIndex={-1} aria-labelledby="booking-result-title">
        <SectionTitle id="booking-result-title">
          {result.status === "confirmed" ? t.bookingSuccess : t.bookingTitle}
        </SectionTitle>
        {result.status === "confirmed" ? (
          <SessionDetails booking={result.booking} addresses={addresses} />
        ) : (
          <VerifyBooking booking={result.booking} onConfirmed={onConfirmed} />
        )}
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <Link href="/client/dashboard#client-sessions" className="font-medium text-accent underline underline-offset-4">
            {t.clientSessionsTitle}
          </Link>
          {result.status === "confirmed" && <Button onClick={onRestart}>{t.bookingAgain}</Button>}
        </div>
      </div>
    </SectionCard>
  );
}
