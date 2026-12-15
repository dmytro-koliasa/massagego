import { withSafeRoute } from "@/lib/http/safe-route";
﻿import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-session.server";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { prisma } from "@/lib/prisma";

const schema = z.object({ id: z.string().cuid(), storage: z.enum(["local", "blob"]) }).strict();
export async function GET() {
  return withSafeRoute("GET /api/admin/privacy/files", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const rows = await prisma.accountFileDeletionTask.findMany({
    where: { storage: null }, select: { id: true, ownerId: true, url: true, createdAt: true },
    orderBy: { createdAt: "asc" }, take: 200,
  });
  return NextResponse.json({ rows });
  });
}
export async function PATCH(request: Request) {
  return withSafeRoute("PATCH /api/admin/privacy/files", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const updated = await prisma.$transaction(async tx => {
    const result = await tx.accountFileDeletionTask.updateMany({ where: { id: parsed.data.id, storage: null }, data: { storage: parsed.data.storage, nextAttemptAt: new Date() } });
    if (!result.count) return false;
    await writeAdminAuditLog({ actorUserId: gate.userId, action: "privacy.storage_verified", meta: { taskId: parsed.data.id, storage: parsed.data.storage } }, tx);
    return true;
  });
  return updated ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found_or_resolved" }, { status: 409 });
  });
}
