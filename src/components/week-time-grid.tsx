"use client";

import type { ComponentProps, Ref } from "react";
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

/**
 * Shared week time grid: plugins, slot bounds, locale, and the hover tooltip.
 * Each screen still owns its events and click behavior (#338).
 */
export function WeekTimeGrid({
  appLocale,
  calendarRef,
  plugins = weekGridLuxonPlugins,
  timeZone,
  ...rest
}: Omit<CalendarProps, "locale" | "plugins" | "timeZone" | "ref"> & {
  appLocale: string;
  calendarRef?: Ref<FullCalendar | null>;
  plugins?: CalendarProps["plugins"];
  timeZone?: string;
}) {
  return (
    <FullCalendar
      ref={calendarRef}
      plugins={plugins}
      initialView="timeGridWeek"
      {...(timeZone ? { timeZone } : {})}
      locale={appLocale === "uk" ? ukLocale : "en"}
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
    />
  );
}

export function WeekGridTooltip({
  tip,
}: {
  tip: { x: number; y: number; text: string } | null;
}) {
  if (!tip) return null;
  return (
    <div
      role="tooltip"
      className="pointer-events-none fixed z-[80] max-w-xs -translate-x-1/2 -translate-y-full whitespace-pre-line rounded-lg border border-surface-border bg-background px-3 py-2 text-left text-xs leading-relaxed text-foreground shadow-[0_12px_30px_rgba(0,0,0,0.16)]"
      style={{ left: tip.x, top: tip.y - 8 }}
    >
      {tip.text}
    </div>
  );
}
