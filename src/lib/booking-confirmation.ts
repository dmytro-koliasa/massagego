import { DateTime } from "luxon";
import { SLOT_MS, isCancelCutoffHours } from "@/lib/booking-constants";
import type { BookingCreateInput } from "@/lib/validation/booking";

export type BookingAttempt = Pick<BookingCreateInput,
  "masseurId" | "slotStarts" | "servicePlace" | "clientAddress" | "massageType">;

export type Confirmation = BookingAttempt & {
  groupId?: string;
  timeZone: string;
  cancelCutoffHours: number;
  sessions?: { id: string; start: string }[];
};

export function groupHours(starts: string[], zone: string, cutoff: number) {
  const groups: { start: DateTime; end: DateTime; deadline: DateTime }[] = [];
  for (const ms of starts.map(s => Date.parse(s)).sort((a, b) => a - b)) {
    const start = DateTime.fromMillis(ms, { zone });
    const end = start.plus({ hours: 1 });
    const previous = groups.at(-1);
    if (previous && previous.end.toMillis() === ms && previous.start.hasSame(start, "day")) {
      previous.end = end;
    } else {
      groups.push({ start, end, deadline: start.minus({ hours: cutoff }) });
    }
  }
  return groups;
}

export function confirmationAddresses(input: BookingAttempt, addresses: string[]) {
  return input.servicePlace === "home_visit" ? [input.clientAddress] : addresses;
}

type Session = {
  id: string;
  groupId?: string | null;
  start: string;
  status: string;
  masseur: { id: string; timezone?: string; cancelCutoffHours?: number };
  servicePlace: string;
  massageType: string | null;
  clientAddress: string | null;
};

export function matchSessions(input: BookingAttempt, rows: Session[]): Confirmation | null {
  const matches = input.slotStarts.map(start => rows.find(row =>
    row?.status === "confirmed" && row.masseur?.id === input.masseurId &&
    Date.parse(row.start) === Date.parse(start) && row.servicePlace === input.servicePlace &&
    row.massageType === input.massageType && (row.clientAddress ?? "") === input.clientAddress
  ));
  if (!matches.length || matches.some(row => !row)) return null;
  const { timezone, cancelCutoffHours } = matches[0]!.masseur;
  if (!timezone || typeof cancelCutoffHours !== "number" || !isCancelCutoffHours(cancelCutoffHours)) return null;
  if (matches.some(row => !row?.id)) return null;
  const groupId = matches[0]?.groupId;
  return { ...input, timeZone: timezone, cancelCutoffHours, groupId: groupId && matches.every(row => row?.groupId === groupId) ? groupId : undefined, sessions: matches.map(row => ({ id: row!.id, start: row!.start })) };
}

export async function checkBooking(input: BookingAttempt, signal: AbortSignal) {
  const starts = input.slotStarts.map(value => Date.parse(value));
  const range = new URLSearchParams({
    from: new Date(Math.min(...starts)).toISOString(),
    to: new Date(Math.max(...starts) + SLOT_MS).toISOString(),
  });
  const response = await fetch("/api/bookings?" + range, { cache: "no-store", signal });
  if (!response.ok) return null;
  const data = await response.json();
  return Array.isArray(data?.bookings) ? matchSessions(input, data.bookings) : null;
}

export function confirmedResult(input: BookingAttempt, data: {
  bookings?: { id: string; slotStart: string | null }[];
  timeZone?: string;
  cancelCutoffHours?: number;
  groupId?: string;
}): Confirmation | null {
  const { bookings, timeZone, cancelCutoffHours } = data;
  if (!Array.isArray(bookings) || bookings.length !== input.slotStarts.length ||
      !timeZone || typeof cancelCutoffHours !== "number" || !isCancelCutoffHours(cancelCutoffHours)) return null;
  const starts = bookings.map(row => row?.id && row.slotStart ? Date.parse(row.slotStart) : NaN);
  if (!input.slotStarts.every(start => starts.includes(Date.parse(start)))) return null;
  return { ...input, timeZone, cancelCutoffHours, groupId: data.groupId, slotStarts: starts.map(ms => new Date(ms).toISOString()), sessions: bookings.map(row => ({ id: row.id, start: new Date(row.slotStart!).toISOString() })) };
}
