import { NextResponse } from "next/server";
import { z } from "zod";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { requireAdmin } from "@/lib/admin-session.server";
import { withSafeRoute } from "@/lib/http/safe-route";
import { prisma } from "@/lib/prisma";

export async function GET() {
  return withSafeRoute("GET /api/admin/block-followups", async () => {
    const gate = await requireAdmin();
    if (!gate.ok) return gate.response;
    const [cases, deliveries] = await Promise.all([
      prisma.blockCancellationFollowUp.findMany({
        where: { deadline: { gt: new Date() }, status: { in: ["needs_contact", "contact_failed"] } },
        orderBy: { deadline: "asc" }, take: 200,
        select: { bookingId: true, status: true, contactPortal: true, deadline: true, updatedAt: true,
          booking: { select: { slotStart: true, clientName: true, clientPhone: true, clientUserId: true,
            client: { select: { name: true, phone: true, deletedAt: true } },
            masseur: { select: { name: true, phone: true, timezone: true, deletedAt: true } } } } },
      }),
      prisma.notificationOutbox.findMany({ where: {
        eventType: { in: ["booking_cancelled_for_client", "booking_cancelled_for_masseur"] },
        OR: [{ status: { in: ["uncertain", "failed", "dead"] } }, { status: "processing", leaseExpiresAt: { lt: new Date() } }, { status: "pending", createdAt: { lte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }],
      }, select: { id: true, channel: true, status: true, eventType: true, createdAt: true }, orderBy: { updatedAt: "asc" }, take: 200 }),
    ]);
    const rows = cases.map(row => {
      const person = row.contactPortal === "masseur" ? row.booking.masseur : row.booking.client;
      const manual = row.contactPortal === "client" && !row.booking.clientUserId;
      return { bookingId: row.bookingId, status: row.status, deadline: row.deadline, updatedAt: row.updatedAt,
        slotStart: row.booking.slotStart, timeZone: row.booking.masseur.timezone,
        name: manual ? row.booking.clientName : person && !person.deletedAt ? person.name : null,
        phone: manual ? row.booking.clientPhone : person && !person.deletedAt ? person.phone : null };
    });
    return NextResponse.json({ rows, deliveries }, { headers: { "Cache-Control": "no-store" } });
  });
}

const schema = z.object({ bookingId: z.string().min(1).max(128), status: z.enum(["needs_contact", "contacted", "contact_failed"]) }).strict();
export async function PATCH(request: Request) {
  return withSafeRoute("PATCH /api/admin/block-followups", async () => {
    const gate = await requireAdmin();
    if (!gate.ok) return gate.response;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    const { bookingId, status } = parsed.data;
    const updated = await prisma.$transaction(async tx => {
      const result = await tx.blockCancellationFollowUp.updateMany({ where: { bookingId, deadline: { gt: new Date() } }, data: { status, lastActorUserId: gate.userId } });
      if (result.count) await writeAdminAuditLog({ actorUserId: gate.userId, action: "block_contact.status", meta: { bookingId, status } }, tx);
      return result.count;
    });
    return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found" }, { status: 404 });
  });
}
