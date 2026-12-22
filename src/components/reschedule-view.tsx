"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cutoffPassedMessage } from "@/components/cancel-booking-dialog";
import { useLanguage } from "@/components/language-provider";
import { MasseurAvailabilityCalendarForClient } from "@/components/masseur-availability-calendar-for-client";
import { SelectedHoursList } from "@/components/selected-hours-list";
import { Button } from "@/components/form/button";
import { SectionCard } from "@/components/section-card";
import { SectionTitle } from "@/components/section-title";
import { formatSlotDateTime } from "@/lib/calendar-time";
import { mainContentProps } from "@/lib/main-content";
import { sortHourStarts } from "@/lib/selected-hours";
import { findLostHours } from "@/lib/selected-hours-check";
import type { RescheduleContext } from "@/lib/reschedule-context.server";

/** Move a whole booking to new hours; the old booking stays until the move succeeds (#387). */
export function RescheduleView({
  id,
  context,
}: {
  id: string;
  context: RescheduleContext | null;
}) {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [lost, setLost] = useState<string[]>([]);
  const [zone, setZone] = useState(context?.timeZone ?? "");
  const [refreshKey, setRefreshKey] = useState(0);
  const [jumpTo, setJumpTo] = useState<{ start: string; nonce: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [retry, setRetry] = useState(false);
  // One key per page visit: pressing the button again after a lost answer is safe.
  const [requestId] = useState(() => crypto.randomUUID());
  const backHref = `/client/sessions/${encodeURIComponent(id)}`;

  if (!context) {
    return (
      <main {...mainContentProps} className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
        <p role="status">{t.rescheduleNotAvailable}</p>
        <Link className="mt-4 inline-flex min-h-11 items-center underline" href={backHref}>
          {t.sessionDetailBackDashboard}
        </Link>
      </main>
    );
  }

  const label = (start: string) => formatSlotDateTime(start, locale, zone || context.timeZone);
  const needed = context.starts.length;
  const sorted = sortHourStarts(selected);
  const ready = sorted.length === needed && !pending;

  async function dropLost(chosen: string[]) {
    setRefreshKey((key) => key + 1);
    const checked = await findLostHours(context!.masseurId, chosen, context!.groupBookingIds);
    if (!checked || checked.lost.length === 0) return;
    setSelected(checked.kept);
    setLost(checked.lost);
  }

  async function confirm() {
    if (!ready) return;
    setPending(true);
    setRetry(false);
    setLost([]);
    try {
      const response = await fetch("/api/bookings/reschedule", {
        method: "POST",
        signal: AbortSignal.timeout(30_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: context!.bookingId, requestId, slotStarts: sorted }),
      });
      if (response.status >= 500 || response.status === 408) {
        setRetry(true);
        return;
      }
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        masseurPhone?: string | null;
        bookings?: { id: string }[];
      };
      if (response.ok) {
        toast.success(t.rescheduleDone);
        const first = data.bookings?.[0]?.id;
        router.push(first ? `/client/sessions/${encodeURIComponent(first)}` : "/client/dashboard#client-sessions");
        return;
      }
      switch (data.error) {
        case "slot_unavailable":
          toast.error(t.bookingSlotUnavailable);
          void dropLost(sorted);
          break;
        case "slot_taken":
          toast.error(t.bookingSlotTaken);
          void dropLost(sorted);
          break;
        case "CLIENT_SLOT_OVERLAP":
          toast.error(t.bookingClientOverlap);
          break;
        case "CLIENT_BOOKING_LIMIT":
          toast.error(t.bookingClientLimit);
          break;
        case "CANCEL_CUTOFF_PASSED":
          toast.error(cutoffPassedMessage(data.masseurPhone, t));
          break;
        case "same_time":
          toast.error(t.rescheduleSameTime);
          break;
        case "HOME_VISIT_MIN_HOURS":
          toast.error(t.bookingHomeVisitMinHoursError.replace("{n}", "2"));
          break;
        case "BOOKING_LEAD_TIME":
        case "BOOKING_WINDOW_EXCEEDED":
          toast.error(t.bookingSlotUnavailable);
          break;
        case "REQUEST_SUPERSEDED":
          toast.error(t.rescheduleSuperseded);
          break;
        case "booking_not_active":
        case "not_found":
        case "MASSEUR_NOT_READY":
        case "masseur_not_found":
          toast.error(t.rescheduleNotAvailable);
          break;
        case "unauthorized":
        case "forbidden":
          toast.error(t.bookingUnauthorized);
          break;
        default:
          toast.error(t.bookingError);
      }
    } catch {
      // The answer may have been lost after the move went through; a repeat is safe.
      setRetry(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <main {...mainContentProps} className="mx-auto w-full max-w-page flex-1 px-[15px] py-10">
      <Link className="inline-flex min-h-11 items-center underline" href={backHref}>
        {t.rescheduleKeep}
      </Link>
      <SectionCard className="mt-6">
        <SectionTitle>{t.rescheduleTitle}</SectionTitle>
        <p className="mt-1 text-sm text-muted">
          {t.rescheduleIntro.replace("{n}", String(needed))} {t.rescheduleDetailsKept}
        </p>
        <div className="mt-4 text-left" data-testid="reschedule-current">
          <p className="text-sm font-medium text-muted">{t.rescheduleCurrent}</p>
          <ul className="mt-1 space-y-1">
            {context.starts.map((start) => (
              <li key={start} className="text-base font-medium text-foreground">
                {label(start)}
              </li>
            ))}
          </ul>
        </div>
      </SectionCard>

      <SectionCard className="mt-8">
        <MasseurAvailabilityCalendarForClient
          masseurId={context.masseurId}
          selectedStarts={selected}
          onChangeSelected={(next) => {
            if (pending) return;
            setSelected(next);
            setLost([]);
          }}
          refreshKey={refreshKey}
          jumpTo={jumpTo}
          releaseBookingIds={context.groupBookingIds}
          disableCancel
          onRulesLoaded={(rules) => setZone(rules.timeZone)}
        />
        <SelectedHoursList
          starts={sorted}
          timeZone={zone || context.timeZone}
          lost={lost}
          onRemove={(start) => {
            setSelected((current) => current.filter((item) => item !== start));
            setLost([]);
          }}
          onGoToWeek={(start) => setJumpTo((current) => ({ start, nonce: (current?.nonce ?? 0) + 1 }))}
          onClear={() => {
            setSelected([]);
            setLost([]);
          }}
        />
      </SectionCard>

      <SectionCard className="mt-8">
        <div className="grid gap-4 text-left sm:grid-cols-2" data-testid="reschedule-compare">
          <div>
            <p className="text-sm font-medium text-muted">{t.rescheduleWas}</p>
            <ul className="mt-1 space-y-1">
              {context.starts.map((start) => (
                <li key={start} className="text-sm text-foreground">
                  {label(start)}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-medium text-muted">{t.rescheduleWillBe}</p>
            {sorted.length > 0 ? (
              <ul className="mt-1 space-y-1">
                {sorted.map((start) => (
                  <li key={start} className="text-sm font-medium text-accent">
                    {label(start)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
        {sorted.length !== needed ? (
          <p role="status" className="mt-4 text-sm text-muted">
            {t.rescheduleChooseMore
              .replace("{n}", String(needed))
              .replace("{chosen}", String(sorted.length))}
          </p>
        ) : null}
        {retry ? (
          <p role="alert" className="mt-4 text-sm text-accent">
            {t.rescheduleRetry}
          </p>
        ) : null}
        <div className="mt-4">
          <Button
            type="button"
            disabled={!ready}
            loading={pending}
            loadingLabel={t.authPleaseWait}
            onClick={() => void confirm()}
          >
            {t.rescheduleConfirm}
          </Button>
        </div>
      </SectionCard>
    </main>
  );
}
