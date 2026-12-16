import { NextResponse } from "next/server";
import { requireClientSession } from "@/lib/client-session.server";
import { SLOT_MS } from "@/lib/booking-constants";
import { withSafeRoute } from "@/lib/http/safe-route";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 5;
export async function GET(request: Request) {
  return withSafeRoute("GET /api/booking-results", async () => {
    const gate = await requireClientSession();
    if (!gate.ok) return gate.response;
    const raw = new URL(request.url).searchParams.get("page") ?? "0";
    if (!/^\d{1,5}$/.test(raw)) return NextResponse.json({ error: "invalid_page" }, { status: 400 });
    const page = Number(raw);
    const groups = await prisma.booking.groupBy({
      by: ["bookingGroupId"],
      where: { clientUserId: gate.userId, bookingGroupId: { not: null } },
      _max: { createdAt: true },
      orderBy: [{ _max: { createdAt: "desc" } }, { bookingGroupId: "desc" }],
      skip: page * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    });
    const now = Date.now();
    const results = await Promise.all(groups.slice(0, PAGE_SIZE).map(async group => {
      const rows = await prisma.booking.findMany({
        where: { clientUserId: gate.userId, bookingGroupId: group.bookingGroupId },
        orderBy: { slotStart: "asc" },
        select: { status: true, slotStart: true, bookingGroupSize: true, masseur: { select: { name: true, deletedAt: true, blockedAt: true } } },
      });
      if (!rows.length || !group.bookingGroupId || !group._max.createdAt) return null;
      const masseur = rows[0].masseur;
      return {
        id: group.bookingGroupId,
        createdAt: group._max.createdAt.toISOString(),
        count: rows[0].bookingGroupSize ?? rows.length,
        missing: Math.max(0, (rows[0].bookingGroupSize ?? rows.length) - rows.length),
        masseurName: masseur.deletedAt || masseur.blockedAt ? null : masseur.name,
        statuses: [...new Set(rows.map(row => row.status === "cancelled" ? "cancelled" : !row.slotStart ? "unavailable" : now < row.slotStart.getTime() ? "upcoming" : now < row.slotStart.getTime() + SLOT_MS ? "ongoing" : "completed"))],
      };
    }));
    return NextResponse.json({ results: results.filter(Boolean), hasMore: groups.length > PAGE_SIZE }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
