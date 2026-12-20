import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { lockMasseurBookings } from "@/lib/booking-conflict";
import { SLOT_MS } from "@/lib/booking-constants";
import { DELETED_USER_NAME_KEY } from "@/lib/deleted-user";
import { clearNearestFreeSlotCache } from "@/lib/masseur-catalog";
import { prisma } from "@/lib/prisma";
import { timeOffBounds, type TimeOffInput } from "@/lib/time-off-period";

type Db = Pick<Prisma.TransactionClient, "timeOff">;

/** Periods of one masseur that touch `[from, to)`. */
export function listTimeOff(masseurId: string, from: Date, to?: Date, db: Db = prisma) {
  return db.timeOff.findMany({
    where: { masseurId, end: { gt: from }, ...(to ? { start: { lt: to } } : {}) },
    orderBy: { start: "asc" },
    select: { id: true, start: true, end: true },
  });
}

export type TimeOffConflict = { bookingId: string; start: string; clientName: string };

export type TimeOffResult =
  | {
      ok: true;
      applied: boolean;
      period: { start: string; end: string };
      /** Published free hours that the period hides. */
      hiddenHours: number;
      conflicts: TimeOffConflict[];
    }
  | { ok: false; error: "invalid_period" | "period_overlap" | "has_bookings" | "not_found"; conflicts?: TimeOffConflict[] };

/**
 * Check or apply a period. `preview` changes nothing. A period with confirmed
 * bookings that have not started is refused under the booking lock (D-2).
 */
export async function saveTimeOff(options: {
  masseurId: string;
  timeZone: string;
  input: TimeOffInput;
  preview: boolean;
  id?: string;
  now?: Date;
}): Promise<TimeOffResult> {
  const { masseurId, id } = options;
  const now = options.now ?? new Date();
  const bounds = timeOffBounds(options.input, options.timeZone);
  if (!bounds || bounds.end <= now) return { ok: false, error: "invalid_period" };
  const { start, end } = bounds;

  const result = await prisma.$transaction(async (tx): Promise<TimeOffResult> => {
    await lockMasseurBookings(tx, masseurId);
    if (id && !(await tx.timeOff.findFirst({ where: { id, masseurId }, select: { id: true } }))) {
      return { ok: false, error: "not_found" };
    }
    const overlapping = await tx.timeOff.findMany({
      where: { masseurId, start: { lt: end }, end: { gt: start }, ...(id ? { id: { not: id } } : {}) },
      select: { start: true, end: true },
    });
    const same = overlapping.length === 1 && +overlapping[0].start === +start && +overlapping[0].end === +end;
    if (overlapping.length > 0 && !(same && !id)) return { ok: false, error: "period_overlap" };

    // An hour that starts inside the period, or is still running into it.
    const hour = { gt: new Date(Math.max(now.getTime(), start.getTime() - SLOT_MS)), lt: end };
    const [bookings, slots] = await Promise.all([
      tx.booking.findMany({
        where: { masseurId, status: "confirmed", slotStart: hour },
        orderBy: { slotStart: "asc" },
        select: { id: true, slotStart: true, clientName: true, client: { select: { deletedAt: true } } },
      }),
      tx.availabilitySlot.findMany({ where: { masseurId, start: hour }, select: { start: true } }),
    ]);
    const conflicts = bookings.map((row) => ({
      bookingId: row.id,
      start: row.slotStart!.toISOString(),
      clientName: row.client?.deletedAt ? DELETED_USER_NAME_KEY : row.clientName,
    }));
    const booked = new Set(conflicts.map((row) => row.start));
    const summary = {
      period: { start: start.toISOString(), end: end.toISOString() },
      hiddenHours: slots.filter((slot) => !booked.has(slot.start.toISOString())).length,
      conflicts,
    };
    if (options.preview) return { ok: true, applied: false, ...summary };
    if (conflicts.length > 0) return { ok: false, error: "has_bookings", conflicts };

    if (id) await tx.timeOff.update({ where: { id }, data: { start, end } });
    else if (!same) await tx.timeOff.create({ data: { masseurId, start, end } });
    return { ok: true, applied: true, ...summary };
  });

  if (result.ok && result.applied) clearNearestFreeSlotCache();
  return result;
}

export async function removeTimeOff(masseurId: string, id: string) {
  const { count } = await prisma.timeOff.deleteMany({ where: { id, masseurId } });
  if (count) clearNearestFreeSlotCache();
  return count > 0;
}
