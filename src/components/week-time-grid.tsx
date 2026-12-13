"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { useLanguage } from "@/components/language-provider";
import { formatCalendarTimeZoneLine, formatWeekTitle } from "@/lib/calendar-time";
import FullCalendar from "@fullcalendar/react";
import interactionPlugin from "@fullcalendar/interaction";
import luxonPlugin from "@fullcalendar/luxon3";
import timeGridPlugin from "@fullcalendar/timegrid";
import ukLocale from "@fullcalendar/core/locales/uk";
import {
  CALENDAR_SLOT_DURATION,
  CALENDAR_SLOT_MAX_TIME,
  CALENDAR_SLOT_MIN_TIME,
} from "@/lib/booking-constants";

export const weekGridLuxonPlugins = [
  luxonPlugin,
  timeGridPlugin,
  interactionPlugin,
];

export const weekGridPlugins = [timeGridPlugin, interactionPlugin];

type CalendarProps = ComponentProps<typeof FullCalendar>;

type Tip = { target: HTMLElement; text: string; x: number; y: number };

function useGridTooltip() {
  const id = useId();
  const [tip, setTip] = useState<Tip | null>(null);
  const listeners = useRef(new WeakMap<HTMLElement, AbortController>());
  const dismiss = () => setTip(null);
  const hide = (target: HTMLElement) =>
    setTip(current => current?.target === target ? null : current);

  const target = tip?.target;
  useEffect(() => {
    if (!target) return;
    target.setAttribute("aria-describedby", id);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setTip(null);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      target.removeAttribute("aria-describedby");
      document.removeEventListener("keydown", onKey);
    };
  }, [target, id]);

  function bind(el: HTMLElement, getText: () => unknown, lane = false) {
    const controller = new AbortController();
    listeners.current.set(el, controller);
    const options = { signal: controller.signal };
    function show(clientX?: number) {
      const text = getText();
      if (!text || typeof text !== "string") return;
      const rect = el.getBoundingClientRect();
      let x = rect.left + rect.width / 2;
      if (lane && clientX !== undefined) {
        const columns = el.closest(".fc")?.querySelectorAll(".fc-timegrid-col.fc-day");
        for (const column of columns ?? []) {
          const day = column.getBoundingClientRect();
          if (clientX >= day.left && clientX < day.right) {
            x = day.left + day.width / 2;
            break;
          }
        }
      }
      const y = rect.top;
      setTip(prev => prev?.target === el && prev.text === text && prev.x === x && prev.y === y
        ? prev : { target: el, text, x, y });
    }

    const hover = (event: PointerEvent) => {
      if (event.pointerType !== "touch" && !event.buttons) show(event.clientX);
    };
    el.addEventListener("pointerenter", hover, options);
    el.addEventListener("pointermove", hover, options);
    el.addEventListener("pointerleave", () => hide(el), options);
    el.addEventListener("pointerdown", dismiss, options);
    if (!lane) {
      el.addEventListener("focus", () => {
        if (el.matches(":focus-visible")) show();
      }, options);
      el.addEventListener("blur", () => hide(el), options);
    }
  }

  function unbind({ el }: { el: HTMLElement }) {
    listeners.current.get(el)?.abort();
    listeners.current.delete(el);
    hide(el);
  }

  const tooltip = tip && (
    <div
      id={id}
      role="tooltip"
      className="pointer-events-none fixed z-[80] max-w-xs -translate-x-1/2 -translate-y-full whitespace-pre-line rounded-lg border border-surface-border bg-background px-3 py-2 text-left text-xs leading-relaxed text-foreground shadow-[0_12px_30px_rgba(0,0,0,0.16)]"
      style={{ left: tip.x, top: tip.y - 8 }}
    >
      {tip.text}
    </div>
  );
  return { tooltip, bind, unbind, dismiss };
}

type WeekTimeGridProps = Omit<CalendarProps, "locale" | "ref" | "timeZone"> & {
  calendarRef?: RefObject<FullCalendar | null>;
  timeZone?: string;
  titleTimeZone?: string;
  range: { from: string; to: string } | null;
  isCurrentWeek: boolean;
  canGoNext?: boolean;
  bookingWindowMessage?: string;
  extraControls?: ReactNode;
  emptySlotHint?: (date: Date) => string;
};

export function WeekTimeGrid({
  calendarRef,
  plugins = weekGridLuxonPlugins,
  timeZone,
  titleTimeZone = timeZone,
  range,
  isCurrentWeek,
  canGoNext = true,
  bookingWindowMessage,
  extraControls,
  emptySlotHint,
  ...rest
}: WeekTimeGridProps) {
  const { locale, t } = useLanguage();
  const localRef = useRef<FullCalendar>(null);
  const ref = calendarRef ?? localRef;
  const { bind, unbind, dismiss, tooltip } = useGridTooltip();
  const title = range && titleTimeZone && formatWeekTitle(range.from, range.to, locale, titleTimeZone);
  const navigation = (
    <div className="flex flex-wrap items-center gap-1">
      <button
        type="button"
        onClick={() => ref.current?.getApi().prev()}
        className="AvailabilityCalendarNavBtn"
        aria-label={t.calendarPreviousWeek}
      >
        ‹
      </button>
      <button
        type="button"
        onClick={() => ref.current?.getApi().next()}
        disabled={!canGoNext}
        className="AvailabilityCalendarNavBtn disabled:cursor-not-allowed disabled:opacity-45"
        aria-label={t.calendarNextWeek}
      >
        ›
      </button>
      <button
        type="button"
        onClick={() => ref.current?.getApi().today()}
        disabled={isCurrentWeek}
        className="AvailabilityCalendarNavBtn AvailabilityCalendarNavBtnWide disabled:cursor-not-allowed disabled:opacity-45"
      >
        {t.availabilityToday}
      </button>
    </div>
  );
  const toolbar = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      {bookingWindowMessage ? (
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {navigation}
          {!canGoNext && <p className="max-w-md text-xs text-muted">{bookingWindowMessage}</p>}
        </div>
      ) : navigation}
      {timeZone ? (
        <div className="pt-1 text-right">
          <h3 className="text-base font-bold text-foreground sm:text-lg">{title}</h3>
          <p className="mt-0.5 text-xs text-muted">
            {formatCalendarTimeZoneLine(t.calendarTimeZoneLabel, timeZone)}
          </p>
        </div>
      ) : (
        <h3 className="pt-1 text-base font-bold text-foreground sm:text-lg">{title}</h3>
      )}
    </div>
  );

  return (
    <>
      <div className="mb-3">
        {extraControls ? (
          <div className="flex w-full flex-col items-stretch gap-3">
            {toolbar}
            {extraControls}
          </div>
        ) : toolbar}
      </div>
      <FullCalendar
        ref={ref}
        plugins={plugins}
        initialView="timeGridWeek"
        {...(timeZone ? { timeZone } : {})}
        locale={locale === "uk" ? ukLocale : "en"}
        headerToolbar={false}
        allDaySlot={false}
        slotMinTime={CALENDAR_SLOT_MIN_TIME}
        slotMaxTime={CALENDAR_SLOT_MAX_TIME}
        slotDuration={CALENDAR_SLOT_DURATION}
        slotLabelInterval={CALENDAR_SLOT_DURATION}
        slotLabelFormat={{
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }}
        snapDuration={CALENDAR_SLOT_DURATION}
        height="auto"
        expandRows
        nowIndicator
        editable={false}
        eventStartEditable={false}
        eventDurationEditable={false}
        slotEventOverlap={false}
        firstDay={1}
        {...rest}
        eventDidMount={info => {
          const eventId = info.event.id;
          bind(info.el, () => ref.current?.getApi().getEventById(eventId)?.extendedProps.hint);
          rest.eventDidMount?.(info);
        }}
        eventWillUnmount={unbind}
        slotLaneDidMount={({ el, date }) => {
          if (emptySlotHint && date) bind(el, () => emptySlotHint(date), true);
        }}
        slotLaneWillUnmount={unbind}
        datesSet={arg => {
          dismiss();
          rest.datesSet?.(arg);
        }}
        eventClick={arg => {
          dismiss();
          rest.eventClick?.(arg);
        }}
      />
      {tooltip}
    </>
  );
}
