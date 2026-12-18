import { withSafeRoute } from "@/lib/http/safe-route";
﻿import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-session.server";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { prisma } from "@/lib/prisma";

const decisionSchema = z.object({
  id: z.string().cuid(),
  decision: z.enum(["sent", "not_sent"]),
  source: z.enum(["provider_dashboard", "provider_support", "server_logs"]),
  technicalId: z.uuid().optional(),
}).strict();

export async function GET() {
  return withSafeRoute("GET /api/admin/privacy/deliveries", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const rows = await prisma.notificationOutbox.findMany({
    where: { OR: [
      { status: { in: ["uncertain", "failed"] } },
      { status: "dead", attemptCount: { gt: 0 } },
      { status: "dead", eventType: { in: ["booking_cancelled_for_client", "booking_cancelled_for_masseur"] } },
      { status: "pending", eventType: { in: ["booking_cancelled_for_client", "booking_cancelled_for_masseur"] }, createdAt: { lte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
      { status: "processing", leaseExpiresAt: { lt: new Date() } },
    ] },
    select: { id: true, channel: true, status: true, eventType: true, createdAt: true, updatedAt: true },
    orderBy: { updatedAt: "asc" }, take: 200,
  });
  return NextResponse.json({ rows });
  });
}

export async function PATCH(request: Request) {
  return withSafeRoute("PATCH /api/admin/privacy/deliveries", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const { id, decision, source, technicalId } = parsed.data;
  const updated = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const result = await tx.notificationOutbox.updateMany({
      where: { id, OR: [
        { status: { in: ["uncertain", "failed"] } },
        { status: "dead", attemptCount: { gt: 0 } },
        { status: "dead", eventType: { in: ["booking_cancelled_for_client", "booking_cancelled_for_masseur"] } },
        { status: "pending", eventType: { in: ["booking_cancelled_for_client", "booking_cancelled_for_masseur"] }, createdAt: { lte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
        { status: "processing", leaseExpiresAt: { lt: new Date() } },
      ] },
      data: decision === "sent"
        ? { status: "sent", sentAt: new Date(), leaseExpiresAt: null, nextAttemptAt: null, lastError: null }
        : { status: "pending", sentAt: null, leaseExpiresAt: null, nextAttemptAt: new Date(), attemptCount: 0, lastError: null },
    });
    if (!result.count) return false;
    await writeAdminAuditLog({ actorUserId: gate.userId, action: "privacy.delivery_verified", meta: {
      outboxId: id, decision, source, ...(technicalId ? { technicalId } : {}),
    } }, tx);
    return true;
  });
  return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found_or_resolved" }, { status: 409 });
  });
}
