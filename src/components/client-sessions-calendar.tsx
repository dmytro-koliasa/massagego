"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CommunicationLanguageList } from "@/components/communication-language-list";
import type { CommunicationLanguageValue } from "@/lib/communication-languages";
import { toast } from "sonner";
import {
  CancelBookingDialog,
  cutoffPassedMessage,
  thaiNeighborCutoffMessage,
} from "@/components/cancel-booking-dialog";
import { Button } from "@/components/form/button";
import { useLanguage } from "@/components/language-provider";
import { ModalDialog } from "@/components/modal-dialog";
import { ReportUserDialog } from "@/components/report-user-dialog";
import { showPersistentThaiHint } from "@/lib/thai-hints";
import {
  DEFAULT_CANCEL_CUTOFF_HOURS,
  DEFAULT_MASSEUR_TIME_ZONE,
} from "@/lib/booking-constants";
import {
  fillTimeHint,
  formatHourRange,
} from "@/lib/calendar-time";
import {
  WeekTimeGrid,
  weekGridPlugins,
} from "@/components/week-time-grid";
import {
  isWithinClientCancelWindow,
  type ClientCancelReasonKey,
} from "@/lib/client-booking-rules";
import { resolveTimeZone, timeZoneLabel } from "@/lib/masseur-time";
import { getMassageTypeLabel } from "@/lib/massage-types";
import { servicePlaceLabel } from "@/components/service-place-labels";
import {
  isServicePlaceId,
  type ServicePlaceId,
} from "@/lib/service-places";

type ClientSession = {
  id: string;
  start: string;
  end: string;
  massageType: string | null;
  servicePlace?: string | null;
  clientAddress?: string | null;
  masseur: {
    id: string;
    name: string | null;
    timezone: string;
    communicationLanguages: CommunicationLanguageValue[];
    phone?: string | null;
    cancelCutoffHours?: number;
  };
};

type CancelTarget = {
  bookingId: string;
  startIso: string;
  timeZone: string;
  massageType: string | null;
  masseurPhone: string | null;
};

type SessionActionTarget = {
  bookingId: string;
  startIso: string;
  masseurTimeZone: string;
  massageType: string | null;
  servicePlace: ServicePlaceId | null;
  clientAddress: string | null;
  masseurPhone: string | null;
  cancelCutoffHours: number;
};

function browserTimeZone() {
  return (
    Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_MASSEUR_TIME_ZONE
  );
}

export function ClientSessionsCalendar() {
  const { t, locale } = useLanguage();
  const [sessions, setSessions] = useState<ClientSession[]>([]);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [isCurrentWeek, setIsCurrentWeek] = useState(false);
  const localZone = browserTimeZone();
  const [loading, setLoading] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [sessionAction, setSessionAction] =
    useState<SessionActionTarget | null>(null);
  const [reportBookingId, setReportBookingId] = useState<string | null>(null);
  const events = useMemo(
    () =>
      sessions.map((session) => {
        const masseurName =
          session.masseur.name?.trim() || t.masseurFallbackName;
        const zone = resolveTimeZone(session.masseur.timezone);
        const zoneLabel = timeZoneLabel(zone, new Date(session.start));
        const hours = formatHourRange(
          new Date(session.start),
          new Date(session.end),
          locale,
          zone,
        );
        const massageTypeLabel = session.massageType
          ? getMassageTypeLabel(session.massageType, locale)
          : null;
        const place =
          session.servicePlace && isServicePlaceId(session.servicePlace)
            ? session.servicePlace
            : null;
        const placeLabel = place ? servicePlaceLabel(t, place) : null;
        const address =
          place === "home_visit" ? session.clientAddress?.trim() || null : null;
        const baseHint = fillTimeHint(
          t.bookingBookedSlotHint,
          hours.start,
          hours.end,
        );
        const [timeLine, ...restHint] = baseHint.split("\n");
        const hint = [
          `${timeLine} (${zoneLabel})`,
          masseurName,
          massageTypeLabel
            ? `${t.bookingMassageType}: ${massageTypeLabel}`
            : null,
          placeLabel ? `${t.bookingServicePlace}: ${placeLabel}` : null,
          address ? `${t.bookingClientAddress}: ${address}` : null,
          ...restHint,
        ]
          .filter(Boolean)
          .join("\n");

        return {
          id: session.id,
          start: session.start,
          end: session.end,
          title: `${masseurName} · ${zoneLabel}`,
          display: "block" as const,
          classNames: ["fc-event-booked", "fc-event-booked-mine"],
          borderColor: "transparent",
          editable: false,
          extendedProps: {
            bookingId: session.id,
            startIso: session.start,
            masseurName,
            masseurTimeZone: zone,
            massageType: session.massageType,
            servicePlace: place,
            clientAddress: address,
            masseurPhone: session.masseur.phone?.trim() || null,
            cancelCutoffHours:
              session.masseur.cancelCutoffHours ?? DEFAULT_CANCEL_CUTOFF_HOURS,
            hint,
          },
        };
      }),
    [
      sessions,
      locale,
      t,
    ],
  );

  const loadSessions = useCallback(
    async (from: string, to: string) => {
      try {
        const response = await fetch(
          `/api/bookings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
          { cache: "no-store" },
        );
        if (!response.ok) {
          toast.error(
            response.status === 401 || response.status === 403
              ? t.bookingUnauthorized
              : t.clientSessionsLoadError,
          );
          return;
        }
        const data = (await response.json()) as { bookings?: ClientSession[] };
        setSessions(
          (data.bookings ?? []).map((booking) => ({
            ...booking,
            masseur: {
              ...booking.masseur,
              timezone: resolveTimeZone(booking.masseur?.timezone),
            },
          })),
        );
      } catch {
        toast.error(t.clientSessionsLoadError);
      } finally {
        setLoading(false);
      }
    },
    [t.bookingUnauthorized, t.clientSessionsLoadError],
  );

  useEffect(() => {
    if (!range) return;
    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      await loadSessions(range.from, range.to);
    })();
    return () => {
      cancelled = true;
    };
  }, [range, loadSessions]);

  function requestCancel(session: {
    bookingId: string;
    startIso: string;
    masseurTimeZone: string;
    massageType: string | null;
    masseurPhone: string | null;
    cancelCutoffHours: number;
  }) {
    if (cancelPending) return;
    const zone = resolveTimeZone(session.masseurTimeZone);
    if (
      !isWithinClientCancelWindow(
        new Date(session.startIso),
        session.cancelCutoffHours,
      )
    ) {
      toast.error(cutoffPassedMessage(session.masseurPhone, t));
      return;
    }
    setCancelTarget({
      bookingId: session.bookingId,
      startIso: session.startIso,
      timeZone: zone,
      massageType: session.massageType,
      masseurPhone: session.masseurPhone,
    });
  }

  function closeCancelDialog() {
    if (cancelPending) return;
    setCancelTarget(null);
  }

  async function confirmCancelBooking(input: {
    cancelReason: ClientCancelReasonKey;
    cancelReasonText: string;
  }) {
    if (!cancelTarget || cancelPending) return;

    setCancelPending(true);
    try {
      const response = await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: cancelTarget.bookingId,
          cancelReason: input.cancelReason,
          cancelReasonText: input.cancelReasonText || undefined,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        message?: string;
        masseurPhone?: string | null;
        neighborHint?: {
          type: string;
          masseurPhone?: string | null;
        };
      } | null;

      if (!response.ok) {
        if (response.status === 429 || data?.error === "rate_limited") {
          toast.error(data?.message || t.authRateLimited.replace("{n}", "1"));
        } else if (data?.error === "CANCEL_CUTOFF_PASSED") {
          toast.error(
            cutoffPassedMessage(
              data.masseurPhone ?? cancelTarget.masseurPhone,
              t,
            ),
          );
        } else if (data?.error === "CANCEL_REASON_REQUIRED") {
          toast.error(t.bookingCancelReasonRequired);
        } else if (response.status === 404) {
          toast.error(t.bookingCancelForbidden);
        } else {
          toast.error(t.bookingCancelError);
        }
        return;
      }

      toast.success(t.bookingCancelSuccess);
      if (data?.neighborHint?.type === "thai_cutoff") {
        showPersistentThaiHint(
          thaiNeighborCutoffMessage(
            data.neighborHint.masseurPhone ?? cancelTarget.masseurPhone,
            t,
          ),
        );
      } else if (data?.neighborHint?.type === "thai_neighbor") {
        showPersistentThaiHint(t.bookingThaiCancelNeighborHint);
      } else if (data?.neighborHint?.type === "home_visit_cutoff") {
        const phone =
          data.neighborHint.masseurPhone ?? cancelTarget.masseurPhone;
        showPersistentThaiHint(
          phone
            ? t.bookingHomeVisitNeighborCutoffWithPhone.replace(
                "{phone}",
                phone,
              )
            : t.bookingHomeVisitNeighborCutoff,
        );
      } else if (data?.neighborHint?.type === "home_visit_neighbor") {
        showPersistentThaiHint(t.bookingHomeVisitCancelNeighborHint);
      }
      setCancelTarget(null);
      if (range) {
        await loadSessions(range.from, range.to);
      }
    } catch {
      toast.error(t.bookingCancelError);
    } finally {
      setCancelPending(false);
    }
  }

  const selectedMasseur = sessionAction
    ? sessions.find(session => session.id === sessionAction.bookingId)?.masseur
    : null;

  return (
    <div className="text-left">
      <div
        className={`AvailabilityCalendar AvailabilityCalendar--noEmptyHover ${loading ? "opacity-80" : ""}`}
      >
        <WeekTimeGrid
          key={locale}
          range={range}
          isCurrentWeek={isCurrentWeek}
          titleTimeZone={localZone}
          plugins={weekGridPlugins}
          selectable={false}
          events={events}
          datesSet={(arg) => {
            const from = arg.start.toISOString();
            const to = arg.end.toISOString();
            const now = Date.now();
            setIsCurrentWeek(
              now >= arg.start.getTime() && now < arg.end.getTime(),
            );
            setRange({ from, to });
          }}
          eventClick={(arg) => {
            const props = arg.event.extendedProps;
            if (
              typeof props.bookingId !== "string" ||
              typeof props.startIso !== "string"
            ) {
              return;
            }
            setSessionAction({
              bookingId: props.bookingId,
              startIso: props.startIso,
              masseurTimeZone:
                typeof props.masseurTimeZone === "string"
                  ? props.masseurTimeZone
                  : DEFAULT_MASSEUR_TIME_ZONE,
              massageType:
                typeof props.massageType === "string"
                  ? props.massageType
                  : null,
              servicePlace:
                typeof props.servicePlace === "string" &&
                isServicePlaceId(props.servicePlace)
                  ? props.servicePlace
                  : null,
              clientAddress:
                typeof props.clientAddress === "string"
                  ? props.clientAddress
                  : null,
              masseurPhone:
                typeof props.masseurPhone === "string"
                  ? props.masseurPhone
                  : null,
              cancelCutoffHours:
                typeof props.cancelCutoffHours === "number"
                  ? props.cancelCutoffHours
                  : DEFAULT_CANCEL_CUTOFF_HOURS,
            });
          }}
        />
      </div>

      <ModalDialog
        open={Boolean(sessionAction)}
        onClose={() => setSessionAction(null)}
        labelledBy="session-actions-title"
        overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
        panelClassName="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-surface-border bg-background p-5 shadow-[0_24px_60px_rgba(0,0,0,0.18)]"
      >
        <h2
          id="session-actions-title"
          className="text-base font-medium text-foreground"
        >
          {t.sessionActionsTitle}
        </h2>
        {selectedMasseur && (
          <div className="mt-3">
            <p className="text-sm font-medium">{selectedMasseur.name?.trim() || t.masseurFallbackName}</p>
            <CommunicationLanguageList compact languages={selectedMasseur.communicationLanguages} />
          </div>
        )}
        {sessionAction?.servicePlace || sessionAction?.massageType ? (
          <div className="mt-3 space-y-0.5 text-sm text-muted">
            {sessionAction.massageType ? (
              <p>
                {t.bookingMassageType}:{" "}
                {getMassageTypeLabel(sessionAction.massageType, locale)}
              </p>
            ) : null}
            {sessionAction.servicePlace ? (
              <p>
                {t.bookingServicePlace}:{" "}
                {servicePlaceLabel(t, sessionAction.servicePlace)}
              </p>
            ) : null}
            {sessionAction.servicePlace === "home_visit" &&
            sessionAction.clientAddress ? (
              <p>
                {t.bookingClientAddress}: {sessionAction.clientAddress}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="mt-5 flex flex-col gap-2">
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              const target = sessionAction;
              if (!target) return;
              setSessionAction(null);
              setReportBookingId(target.bookingId);
            }}
          >
            {t.complaintReportAction}
          </Button>
          <Button
            fullWidth
            onClick={() => {
              const target = sessionAction;
              if (!target) return;
              setSessionAction(null);
              requestCancel(target);
            }}
          >
            {t.sessionActionsCancel}
          </Button>
          <Button
            variant="ghost"
            fullWidth
            className="mt-1"
            onClick={() => setSessionAction(null)}
          >
            {t.sessionActionsClose}
          </Button>
        </div>
      </ModalDialog>

      {reportBookingId ? (
        <ReportUserDialog
          bookingId={reportBookingId}
          portal="client"
          open
          onClose={() => setReportBookingId(null)}
        />
      ) : null}

      {cancelTarget ? (
        <CancelBookingDialog
          startIso={cancelTarget.startIso}
          timeZone={cancelTarget.timeZone}
          massageType={cancelTarget.massageType}
          pending={cancelPending}
          onClose={closeCancelDialog}
          onConfirm={(input) => void confirmCancelBooking(input)}
        />
      ) : null}
    </div>
  );
}
