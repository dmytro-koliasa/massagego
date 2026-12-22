import { availabilityRangesFor, splitByFreeHours } from "@/lib/selected-hours";

/**
 * Ask the availability API which of the chosen hours are still free (#389, #387).
 * Hours whose booking id is in `freeBookingIds` count as free: they are the
 * client's own hours that a move is about to release. Returns null when the
 * answer could not be read; the caller then keeps the choice as it is.
 */
export async function findLostHours(
  masseurId: string,
  chosen: string[],
  freeBookingIds: readonly string[] = [],
): Promise<{ kept: string[]; lost: string[] } | null> {
  try {
    const free: string[] = [];
    const released = new Set(freeBookingIds);
    for (const range of availabilityRangesFor(chosen)) {
      const response = await fetch(
        `/api/masseurs/${masseurId}/availability?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`,
      );
      if (!response.ok) return null;
      const data = (await response.json()) as {
        slots?: { start: string; status?: string; bookingId?: string | null }[];
      };
      for (const slot of data.slots ?? []) {
        if (slot.status !== "booked" || (slot.bookingId && released.has(slot.bookingId))) {
          free.push(slot.start);
        }
      }
    }
    return splitByFreeHours(chosen, free);
  } catch {
    return null;
  }
}
