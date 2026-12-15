import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import {
  lastCancellationSince,
  mapRecentCancellations,
  RECENT_CANCELLATIONS_LIMIT,
} from "@/lib/last-cancellation";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  return withSafeRoute("GET /api/masseur/cancellations", async () => {
  const gate = await requireMasseurSession();
  if (!gate.ok) return gate.response;

  const since = lastCancellationSince();
  const rows = await prisma.booking.findMany({
    where: {
      masseurId: gate.userId,
      status: "cancelled",
      cancelledBy: "client",
      cancelledAt: { gte: since },
      cancelReason: { not: null },
      slotStart: { not: null },
    },
    orderBy: { cancelledAt: "desc" },
    take: RECENT_CANCELLATIONS_LIMIT,
    select: {
      id: true,
      slotStart: true,
      cancelledAt: true,
      clientName: true,
      cancelReason: true,
      cancelReasonText: true,
      client: { select: { deletedAt: true } },
    },
  });

  return NextResponse.json({
    cancellations: mapRecentCancellations(rows.map(row => ({
      ...row,
      cancelReasonText: row.client?.deletedAt ? null : row.cancelReasonText,
    }))),
  });
  });
}
