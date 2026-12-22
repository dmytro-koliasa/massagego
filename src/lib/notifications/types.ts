export const NOTIFICATION_EVENT_TYPES = [
  "booking_created",
  "booking_cancelled_by_client",
  "booking_cancelled_by_masseur",
  "booking_cancelled_client_deleted",
  "booking_cancelled_for_client",
  "booking_cancelled_for_masseur",
  "booking_confirmed",
  "booking_reminder",
  "free_time_available",
] as const;

export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];

/** Cancellations + confirmation must keep ≥1 channel (email until Telegram). */
export const CRITICAL_NOTIFICATION_EVENTS: ReadonlySet<NotificationEventType> =
  new Set([
    "booking_cancelled_by_client",
    "booking_cancelled_by_masseur",
    "booking_cancelled_client_deleted",
    "booking_cancelled_for_client",
    "booking_cancelled_for_masseur",
    "booking_confirmed",
  ]);

/** Which portal role receives each event. */
export const NOTIFICATION_EVENT_RECIPIENT_PORTAL: Record<
  NotificationEventType,
  "masseur" | "client"
> = {
  booking_created: "masseur",
  booking_cancelled_by_client: "masseur",
  booking_cancelled_by_masseur: "client",
  booking_cancelled_client_deleted: "masseur",
  booking_cancelled_for_client: "client",
  booking_cancelled_for_masseur: "masseur",
  booking_confirmed: "client",
  booking_reminder: "client",
  free_time_available: "client",
};

export type NotificationPayload = {
  locale: "en" | "uk";
  slotStartIso: string;
  timeZone: string;
  timeZoneLabel: string;
  massageType: string | null;
  servicePlace?: string | null;
  clientAddress?: string | null;
  hasClientNote?: boolean;
  /** Set when the booking replaces an earlier one (#387): the first earlier hour. */
  rescheduledFromIso?: string | null;
  /** Hours moved together (#387); 1 when omitted. */
  hourCount?: number;
  /** Free-time notice (#386): the nearest matching windows, at most five. */
  windows?: { start: string; hours: number }[];
  otherPartyName: string;
  cancelReasonKey?: string | null;
  cancelReasonText?: string | null;
  appPath: string;
};

export const NOTIFICATION_RETRY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Backoff after attempt 1, 2, 3, 4+ (minutes). */
export const NOTIFICATION_RETRY_BACKOFF_MINUTES = [1, 5, 15, 30] as const;
