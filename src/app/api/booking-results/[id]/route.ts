import { NextResponse } from "next/server";
import { requireClientSession } from "@/lib/client-session.server";
import { withSafeRoute } from "@/lib/http/safe-route";
import { prisma } from "@/lib/prisma";
import { getSessionDetails } from "@/lib/session-details.server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return withSafeRoute("GET /api/booking-results/[id]", async () => {
    const gate = await requireClientSession();
    if (!gate.ok) return gate.response;
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const rows = await prisma.booking.findMany({
      where: { clientUserId: gate.userId, bookingGroupId: id },
      orderBy: [{ slotStart: "asc" }, { id: "asc" }],
      select: { id: true, createdAt: true, bookingGroupSize: true, masseur: { select: { blockedAt: true, deletedAt: true } } },
    });
    if (!rows.length) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const now = new Date();
    const sessions = await Promise.all(rows.map(async row => {
      const details = await getSessionDetails(row.id, { userId: gate.userId, portal: "client" }, now);
      if (!details) return null;
      return {
        id: details.id, start: details.start, end: details.end, timeZone: details.timeZone,
        status: details.status, massageType: details.massageType, servicePlace: details.servicePlace,
        clientAddress: details.clientAddress, cancelDeadline: details.cancelDeadline,
        masseurName: row.masseur.blockedAt || row.masseur.deletedAt ? null : details.masseurName,
        profileHref: details.profileHref,
      };
    }));
    const available = sessions.filter(item => item !== null);
    return NextResponse.json({ result: { createdAt: rows[0].createdAt.toISOString(), count: rows[0].bookingGroupSize ?? rows.length, missing: Math.max(0, (rows[0].bookingGroupSize ?? rows.length) - available.length), sessions: available } }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
