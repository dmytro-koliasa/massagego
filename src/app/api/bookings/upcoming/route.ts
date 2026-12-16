import { NextResponse } from "next/server";
import { SLOT_MS } from "@/lib/booking-constants";
import { requireClientSession } from "@/lib/client-session.server";
import { withSafeRoute } from "@/lib/http/safe-route";
import { resolveTimeZone } from "@/lib/masseur-time";
import { prisma } from "@/lib/prisma";

export async function GET() {
  return withSafeRoute("GET /api/bookings/upcoming", async () => {
    const gate = await requireClientSession();
    if (!gate.ok) return gate.response;
    const now = new Date();
    const bookings = await prisma.booking.findMany({
      where: {
        clientUserId: gate.userId,
        status: "confirmed",
        slotStart: { gt: new Date(now.getTime() - SLOT_MS) },
      },
      orderBy: [{ slotStart: "asc" }, { id: "asc" }],
      select: {
        id: true,
        slotStart: true,
        massageType: true,
        masseur: { select: { name: true, deletedAt: true, timezone: true } },
      },
    });
    return NextResponse.json({
      serverNow: now.toISOString(),
      sessions: bookings.map((booking) => ({
        id: booking.id,
        start: booking.slotStart!.toISOString(),
        end: new Date(booking.slotStart!.getTime() + SLOT_MS).toISOString(),
        massageType: booking.massageType,
        masseurName: booking.masseur.deletedAt ? null : booking.masseur.name,
        masseurDeleted: Boolean(booking.masseur.deletedAt),
        timeZone: resolveTimeZone(booking.masseur.timezone),
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
