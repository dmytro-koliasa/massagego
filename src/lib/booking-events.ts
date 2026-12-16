export const BOOKINGS_CHANGED_EVENT = "massagego:bookings-changed";

export function notifyBookingsChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(BOOKINGS_CHANGED_EVENT));
}
