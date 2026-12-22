import "server-only";
import { getClientBookableMasseur } from "@/lib/client-bookable-masseur";
import { resolveBookingSettings } from "@/lib/booking-settings";
import { isWithinClientCancelWindow } from "@/lib/client-booking-rules";
import { resolveTimeZone } from "@/lib/masseur-time";
import { prisma } from "@/lib/prisma";

export type RescheduleContext = {
  /** Booking to send with the move; any hour of the group works. */
  bookingId: string;
  masseurId: string;
  masseurName: string | null;
  timeZone: string;
  /** Current hours of the group, sorted. */
  starts: string[];
  /** Ids of the hours being moved: the calendar treats them as free. */
  groupBookingIds: string[];
  massageType: string | null;
  servicePlace: string;
  cancelCutoffHours: number;
};

/**
 * What the client may move for this booking (#387), or null: not theirs, not
 * confirmed, past the cancel cut-off for any hour of the group, or the masseur
 * can no longer be booked. The same null for every reason.
 */
export async function getRescheduleContext(
  bookingId: string,
  clientUserId: string,
  now = new Date(),
): Promise<RescheduleContext | null> {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, clientUserId, status: "confirmed", slotStart: { not: null } },
    select: {
      id: true,
      bookingGroupId: true,
      masseurId: true,
      masseur: { select: { id: true, name: true, timezone: true, cancelCutoffHours: true, bookingLeadHours: true } },
    },
  });
  if (!booking) return null;

  const group = await prisma.booking.findMany({
    where: {
      clientUserId,
      masseurId: booking.masseurId,
      status: "confirmed",
      slotStart: { not: null },
      ...(booking.bookingGroupId ? { bookingGroupId: booking.bookingGroupId } : { id: booking.id }),
    },
    orderBy: { slotStart: "asc" },
    select: { id: true, slotStart: true, massageType: true, servicePlace: true },
  });
  if (group.length === 0) return null;

  const { cancelCutoffHours } = resolveBookingSettings(booking.masseur);
  if (group.some((row) => !isWithinClientCancelWindow(row.slotStart!, cancelCutoffHours, now))) {
    return null;
  }
  if (!(await getClientBookableMasseur(booking.masseurId))) return null;

  return {
    bookingId: booking.id,
    masseurId: booking.masseurId,
    masseurName: booking.masseur.name,
    timeZone: resolveTimeZone(booking.masseur.timezone),
    starts: group.map((row) => row.slotStart!.toISOString()),
    groupBookingIds: group.map((row) => row.id),
    massageType: group[0]!.massageType,
    servicePlace: group[0]!.servicePlace,
    cancelCutoffHours,
  };
}
