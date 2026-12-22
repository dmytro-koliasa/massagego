import type { Locale } from "@/lib/i18n";
import { dictionaries } from "@/lib/i18n";
import type {
  NotificationEventType,
  NotificationPayload,
} from "@/lib/notifications/types";
import { DateTime } from "luxon";

function formatSlotAt(iso: string, payload: NotificationPayload): string {
  const dt = DateTime.fromISO(iso, { zone: payload.timeZone });
  const when = dt.isValid ? dt.toFormat("dd LLL yyyy, HH:mm") : iso;
  return `${when} (${payload.timeZoneLabel})`;
}

function formatSlot(payload: NotificationPayload): string {
  return formatSlotAt(payload.slotStartIso, payload);
}

/** Old and new time of a moved session (#387). */
function movedLines(locale: Locale, payload: NotificationPayload): string[] {
  const lines = [
    locale === "uk"
      ? `Було: ${formatSlotAt(payload.rescheduledFromIso ?? "", payload)}`
      : `Was: ${formatSlotAt(payload.rescheduledFromIso ?? "", payload)}`,
    locale === "uk" ? `Стало: ${formatSlot(payload)}` : `Now: ${formatSlot(payload)}`,
  ];
  if ((payload.hourCount ?? 1) > 1) {
    lines.push(
      locale === "uk"
        ? `Годин поспіль: ${payload.hourCount}`
        : `Hours in a row: ${payload.hourCount}`,
    );
  }
  return lines;
}

function cancelReasonLine(
  locale: Locale,
  payload: NotificationPayload,
): string | null {
  if (!payload.cancelReasonKey) return null;
  const dict = dictionaries[locale];
  const key =
    `cancelReason_${payload.cancelReasonKey}` as keyof typeof dict;
  const label =
    typeof dict[key] === "string"
      ? (dict[key] as string)
      : null;
  if (payload.cancelReasonKey === "client_account_deleted") {
    return locale === "uk"
      ? "Причина: клієнт видалив обліковий запис"
      : "Reason: client deleted their account";
  }
  if (!label) return null;
  return locale === "uk" ? `Причина: ${label}` : `Reason: ${label}`;
}

function openLink(locale: Locale, origin: string, path: string): string {
  const url = `${origin.replace(/\/$/, "")}${path}`;
  return locale === "uk" ? `Відкрити в застосунку: ${url}` : `Open in app: ${url}`;
}

function massageLine(locale: Locale, massageType: string | null): string | null {
  if (!massageType?.trim()) return null;
  return locale === "uk"
    ? `Тип масажу: ${massageType}`
    : `Massage type: ${massageType}`;
}

type RenderedEmail = { subject: string; text: string; html: string };

function wrapHtml(text: string): string {
  const escaped = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\n", "<br/>");
  return `<!doctype html><html><body style="font-family:sans-serif;line-height:1.5">${escaped}</body></html>`;
}

export function renderNotificationEmail(
  eventType: NotificationEventType,
  payload: NotificationPayload,
  origin: string,
): RenderedEmail {
  const locale = payload.locale === "uk" ? "uk" : "en";
  const slot = formatSlot(payload);
  const link = openLink(locale, origin, payload.appPath);
  const massage = massageLine(locale, payload.massageType);
  const reason = cancelReasonLine(locale, payload);

  const lines: string[] = [];
  let subject: string;

  switch (eventType) {
    case "booking_created":
      if (payload.rescheduledFromIso) {
        subject = locale === "uk" ? "Бронювання перенесено" : "Booking rescheduled";
        lines.push(
          locale === "uk"
            ? `${payload.otherPartyName} переніс(ла) сеанс.`
            : `${payload.otherPartyName} moved a session.`,
          ...movedLines(locale, payload),
        );
        break;
      }
      subject =
        locale === "uk" ? "Нове бронювання" : "New booking";
      lines.push(
        locale === "uk"
          ? `${payload.otherPartyName} записався(лась) на сеанс.`
          : `${payload.otherPartyName} booked a session.`,
        slot,
      );
      break;
    case "booking_confirmed":
      if (payload.rescheduledFromIso) {
        subject = locale === "uk" ? "Сеанс перенесено" : "Session rescheduled";
        lines.push(
          locale === "uk"
            ? `Ваш сеанс з ${payload.otherPartyName} перенесено.`
            : `Your session with ${payload.otherPartyName} was moved.`,
          ...movedLines(locale, payload),
        );
        break;
      }
      subject = dictionaries[locale].bookingSuccess;
      lines.push(
        locale === "uk"
          ? `Ваш сеанс з ${payload.otherPartyName} підтверджено.`
          : `Your session with ${payload.otherPartyName} is confirmed.`,
        slot,
      );
      break;
    case "free_time_available":
      subject =
        locale === "uk"
          ? `Є вільний час: ${payload.otherPartyName}`
          : `Free time with ${payload.otherPartyName}`;
      lines.push(
        locale === "uk"
          ? `У масажиста ${payload.otherPartyName} з'явився вільний час за вашою підпискою:`
          : `New free time appeared with ${payload.otherPartyName} for your subscription:`,
        ...(payload.windows ?? []).map((window) =>
          locale === "uk"
            ? `• ${formatSlotAt(window.start, payload)}, годин: ${window.hours}`
            : `• ${formatSlotAt(window.start, payload)}, ${window.hours} h`,
        ),
        locale === "uk"
          ? "Час може змінитися, тож перед записом перевірте календар."
          : "The time may change, so check the calendar before booking.",
      );
      break;
    case "booking_reminder":
      subject =
        locale === "uk" ? "Нагадування про сеанс" : "Session reminder";
      lines.push(
        locale === "uk"
          ? `Нагадуємо про ваш сеанс з ${payload.otherPartyName}.`
          : `Reminder: your session with ${payload.otherPartyName} is coming up.`,
        slot,
      );
      break;
    case "booking_cancelled_by_client":
      subject =
        locale === "uk"
          ? "Клієнт скасував бронювання"
          : "Client cancelled a booking";
      lines.push(
        locale === "uk"
          ? `${payload.otherPartyName} скасував(ла) сеанс.`
          : `${payload.otherPartyName} cancelled a session.`,
        slot,
      );
      break;
    case "booking_cancelled_by_masseur":
      subject =
        locale === "uk"
          ? "Масажист скасував бронювання"
          : "Masseur cancelled a booking";
      lines.push(
        locale === "uk"
          ? `${payload.otherPartyName} скасував(ла) ваш сеанс.`
          : `${payload.otherPartyName} cancelled your session.`,
        slot,
      );
      break;
    case "booking_cancelled_for_client":
    case "booking_cancelled_for_masseur":
      subject = locale === "uk" ? "Сеанс скасовано" : "Session cancelled";
      lines.push(locale === "uk" ? "Ваш сеанс скасовано." : "Your session has been cancelled.", slot);
      if (eventType === "booking_cancelled_for_client") {
        lines.push(locale === "uk" ? "Ви можете записатися на новий сеанс в застосунку." : "You can book a new session in the app.");
      }
      break;
    case "booking_cancelled_client_deleted":
      subject =
        locale === "uk"
          ? "Бронювання скасовано (акаунт клієнта видалено)"
          : "Booking cancelled (client account deleted)";
      lines.push(
        locale === "uk"
          ? `Сеанс з ${payload.otherPartyName} скасовано автоматично.`
          : `The session with ${payload.otherPartyName} was cancelled automatically.`,
        slot,
      );
      break;
    default: {
      const _exhaustive: never = eventType;
      throw new Error(`Unknown event: ${_exhaustive}`);
    }
  }

  if (massage) lines.push(massage);
  if (reason) lines.push(reason);
  lines.push(link);

  const text = lines.join("\n");
  return { subject, text, html: wrapHtml(text) };
}

/** Plain Telegram body — same facts as email, no HTML. */
export function renderNotificationTelegram(
  eventType: NotificationEventType,
  payload: NotificationPayload,
  origin: string,
): { text: string } {
  const email = renderNotificationEmail(eventType, payload, origin);
  return { text: `${email.subject}\n\n${email.text}` };
}

/** In-app feed copy — same facts as email, without the open-in-app URL line. */
export function renderInAppNotification(
  eventType: NotificationEventType,
  payload: NotificationPayload,
): { title: string; body: string } {
  const email = renderNotificationEmail(eventType, payload, "https://app.local");
  const lines = email.text
    .split("\n")
    .filter((line) => !/^Open in app:|^Відкрити в застосунку:/.test(line));
  return { title: email.subject, body: lines.join("\n") };
}

/** Deep link target for an inbox row (portal pages that already exist). */
export function inAppNotificationHref(
  eventType: NotificationEventType,
  bookingId?: string | null,
): string {
  if (bookingId) {
    const portal = eventType === "booking_created" || eventType === "booking_cancelled_by_client" || eventType === "booking_cancelled_client_deleted" || eventType === "booking_cancelled_for_masseur" ? "masseur" : "client";
    return `${portal === "masseur" ? "/masseur/dashboard" : "/client"}/sessions/${encodeURIComponent(bookingId)}`;
  }
  switch (eventType) {
    case "booking_created":
    case "booking_cancelled_by_client":
    case "booking_cancelled_client_deleted":
    case "booking_cancelled_for_masseur":
      return "/masseur/dashboard";
    case "booking_confirmed":
    case "booking_cancelled_by_masseur":
    case "booking_cancelled_for_client":
    case "booking_reminder":
    case "free_time_available":
      return "/client/dashboard";
    default: {
      const _exhaustive: never = eventType;
      throw new Error(`Unknown event: ${_exhaustive}`);
    }
  }
}

/** Guard for tests: rendered bodies must not contain phone-like digits runs. */
export function emailBodyLooksPhoneFree(text: string): boolean {
  // Reject E.164-ish or long digit groups that look like phone numbers.
  return !/\+?\d[\d\s()-]{8,}\d/.test(text);
}
