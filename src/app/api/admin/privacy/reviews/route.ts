import { withSafeRoute } from "@/lib/http/safe-route";
﻿import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-session.server";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import { prisma } from "@/lib/prisma";
const schema = z.object({ id: z.string().cuid(), verifiedNoHold: z.literal(true) }).strict();
export async function GET() {
  return withSafeRoute("GET /api/admin/privacy/reviews", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const rows = await prisma.masseurReview.findMany({
    where: { masseur: { deletedAt: { not: null } } },
    select: { id: true, createdAt: true, _count: { select: { complaints: { where: { status: "open" } } } } },
    orderBy: { createdAt: "asc" }, take: 200,
  });
  return NextResponse.json({ rows });
  });
}
export async function DELETE(request: Request) {
  return withSafeRoute("DELETE /api/admin/privacy/reviews", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const removed = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    await tx.$queryRaw`SELECT id FROM "MasseurReview" WHERE id = ${parsed.data.id} FOR UPDATE`;
    const result = await tx.masseurReview.deleteMany({ where: { id: parsed.data.id, masseur: { deletedAt: { not: null } }, complaints: { none: { status: "open" } } } });
    if (!result.count) return false;
    await writeAdminAuditLog({ actorUserId: gate.userId, action: "privacy.review_deleted", meta: { reviewId: parsed.data.id } }, tx);
    return true;
  });
  return removed ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_eligible" }, { status: 409 });
  });
}
