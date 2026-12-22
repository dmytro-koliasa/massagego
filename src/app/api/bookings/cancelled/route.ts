import { NextResponse } from "next/server";
import { cancelledBookingEligibleBefore } from "@/lib/booking-cleanup-rules";
import {
  CANCELLED_SESSIONS_LIMIT,
  toCancelledSession,
} from "@/lib/cancelled-sessions";
import { requireClientSession } from "@/lib/client-session.server";
import { withSafeRoute } from "@/lib/http/safe-route";
import { prisma } from "@/lib/prisma";

/** Client cancellation history inside the retention window (#388). */
export async function GET() {
  return withSafeRoute("GET /api/bookings/cancelled", async () => {
    const gate = await requireClientSession();
    if (!gate.ok) return gate.response;
    const rows = await prisma.booking.findMany({
      where: {
        clientUserId: gate.userId,
        status: "cancelled",
        slotStart: { not: null },
        cancelledAt: { not: null, gt: cancelledBookingEligibleBefore(new Date()) },
      },
      orderBy: [{ cancelledAt: "desc" }, { id: "asc" }],
      take: CANCELLED_SESSIONS_LIMIT,
      select: {
        id: true,
        slotStart: true,
        cancelledAt: true,
        cancelledBy: true,
        cancelReason: true,
        cancelReasonText: true,
        client: { select: { deletedAt: true } },
        masseur: { select: { name: true, timezone: true, deletedAt: true } },
      },
    });
    return NextResponse.json(
      {
        sessions: rows.map((row) =>
          toCancelledSession({
            ...row,
            slotStart: row.slotStart!,
            cancelledAt: row.cancelledAt!,
          }),
        ),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  });
}
