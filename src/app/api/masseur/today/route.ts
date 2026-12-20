import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/http/route-error";
import { withSafeRoute } from "@/lib/http/safe-route";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { resolveTimeZone } from "@/lib/masseur-time";
import {
  buildMasseurToday,
  todayBounds,
  TODAY_CHANGES_WINDOW_MS,
} from "@/lib/masseur-today";
import { listTimeOff } from "@/lib/time-off";
import { isInTimeOff } from "@/lib/time-off-period";
import { prisma } from "@/lib/prisma";

const bookingSelect = {
  id: true,
  slotStart: true,
  bookingGroupId: true,
  clientUserId: true,
  clientName: true,
  clientPhone: true,
  massageType: true,
  servicePlace: true,
  createdAt: true,
  cancelledAt: true,
  client: { select: { deletedAt: true } },
} as const;

/** Enough hours to contain the whole next visit. */
const UPCOMING_ROWS = 24;
const CHANGED_ROWS = 100;

export async function GET() {
  return withSafeRoute("GET /api/masseur/today", async () => {
    try {
      const gate = await requireMasseurSession({ withTimeZone: true });
      if (!gate.ok) return gate.response;

      const now = new Date();
      const timeZone = resolveTimeZone(gate.timeZone);
      const { from, to } = todayBounds(now, timeZone);
      const since = new Date(now.getTime() - TODAY_CHANGES_WINDOW_MS);
      const masseurId = gate.userId;

      const [slots, today, upcoming, changed, timeOffs] = await Promise.all([
        prisma.availabilitySlot.findMany({
          where: { masseurId, start: { gte: from, lt: to } },
          select: { start: true },
        }),
        prisma.booking.findMany({
          where: { masseurId, status: "confirmed", slotStart: { gte: from, lt: to } },
          select: bookingSelect,
        }),
        prisma.booking.findMany({
          where: { masseurId, status: "confirmed", slotStart: { gt: now } },
          orderBy: { slotStart: "asc" },
          take: UPCOMING_ROWS,
          select: bookingSelect,
        }),
        prisma.booking.findMany({
          where: {
            masseurId,
            slotStart: { not: null },
            OR: [
              { status: "confirmed", clientUserId: { not: null }, createdAt: { gte: since } },
              { status: "cancelled", cancelledBy: "client", cancelledAt: { gte: since } },
            ],
          },
          orderBy: { updatedAt: "desc" },
          take: CHANGED_ROWS,
          select: bookingSelect,
        }),
        listTimeOff(masseurId, from, to),
      ]);

      // Every query above filters on a non-null slotStart.
      const rows = <T extends { slotStart: Date | null }>(list: T[]) =>
        list as (T & { slotStart: Date })[];

      // No phone, address, note or cancellation text: the session card has them.
      return NextResponse.json(
        buildMasseurToday({
          now,
          timeZone,
          slotStarts: slots.map((slot) => slot.start).filter((start) => !isInTimeOff(start, timeOffs)),
          today: rows(today),
          upcoming: rows(upcoming),
          changed: rows(changed),
        }),
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      logRouteError("masseur/today", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}
