import { withSafeRoute } from "@/lib/http/safe-route";
﻿import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-session.server";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { prisma } from "@/lib/prisma";

const schema = z.object({ kind: z.enum(["complaint", "audit"]), id: z.string().cuid(), verifiedNoHold: z.literal(true) }).strict();
function cutoff() { const date = new Date(); date.setUTCFullYear(date.getUTCFullYear() - 1); return date; }
function complaintReference(json: string | null): string | null {
  try {
    const value: unknown = json ? JSON.parse(json) : null;
    return value && typeof value === "object" && "complaintId" in value && typeof value.complaintId === "string" ? value.complaintId : null;
  } catch { return null; }
}
export async function GET() {
  return withSafeRoute("GET /api/admin/privacy/retention", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const [complaints, audits] = await Promise.all([
    prisma.complaint.findMany({ where: { status: { not: "open" }, resolvedAt: { lte: cutoff() }, OR: [{ reporter: { deletedAt: { not: null } } }, { target: { deletedAt: { not: null } } }] }, select: { id: true, status: true, resolvedAt: true }, take: 200, orderBy: { resolvedAt: "asc" } }),
    prisma.adminAuditLog.findMany({ where: { createdAt: { lte: cutoff() }, targetUserId: { not: null } }, select: { id: true, targetUserId: true, action: true, createdAt: true, metaJson: true }, take: 500, orderBy: { createdAt: "asc" } }),
  ]);
  const targets = [...new Set(audits.flatMap(row => row.targetUserId ? [row.targetUserId] : []))];
  const deleted = await prisma.user.findMany({ where: { id: { in: targets }, deletedAt: { not: null } }, select: { id: true } });
  const deletedIds = new Set(deleted.map(user => user.id));
  const complaintIds = audits.flatMap(row => { const id = complaintReference(row.metaJson); return id ? [id] : []; });
  const related = await prisma.complaint.findMany({ where: { id: { in: complaintIds }, OR: [{ reporter: { deletedAt: { not: null } } }, { target: { deletedAt: { not: null } } }] }, select: { id: true } });
  const relatedIds = new Set(related.map(row => row.id));
  return NextResponse.json({ complaints, audits: audits.filter(row => (row.targetUserId && deletedIds.has(row.targetUserId)) || relatedIds.has(complaintReference(row.metaJson) ?? "")).map(({ id, action, createdAt }) => ({ id, action, createdAt })) });
  });
}
export async function DELETE(request: Request) {
  return withSafeRoute("DELETE /api/admin/privacy/retention", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const { kind, id } = parsed.data;
  const removed = await prisma.$transaction(async tx => {
    if (kind === "complaint") {
      const item = await tx.complaint.findUnique({ where: { id }, select: { bookingId: true } });
      if (!item) return false;
      if (item.bookingId) await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${item.bookingId} FOR UPDATE`;
      const result = await tx.complaint.deleteMany({ where: { id, status: { not: "open" }, resolvedAt: { lte: cutoff() }, OR: [{ reporter: { deletedAt: { not: null } } }, { target: { deletedAt: { not: null } } }], AND: [{ OR: [{ bookingId: null }, { booking: { is: { hasRetentionHold: false, complaints: { none: { status: "open" } } } } }] }] } });
      if (!result.count) return false;
    } else {
      const audit = await tx.adminAuditLog.findUnique({ where: { id } });
      if (!audit || audit.createdAt > cutoff()) return false;
      const user = audit.targetUserId ? await tx.user.findFirst({ where: { id: audit.targetUserId, deletedAt: { not: null } }, select: { id: true } }) : null;
      let metadata: unknown;
      try { metadata = audit.metaJson ? JSON.parse(audit.metaJson) : null; } catch { return false; }
      const complaintId = metadata && typeof metadata === "object" && "complaintId" in metadata ? metadata.complaintId : null;
      if (complaintId !== null && typeof complaintId !== "string") return false;
      if (complaintId) {
        const link = await tx.complaint.findUnique({ where: { id: complaintId }, select: { bookingId: true } });
        if (!link) return false;
        if (link.bookingId) await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${link.bookingId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM "Complaint" WHERE id = ${complaintId} FOR UPDATE`;
        const complaint = await tx.complaint.findUnique({ where: { id: complaintId }, select: { status: true, resolvedAt: true, bookingId: true, reporter: { select: { deletedAt: true } }, target: { select: { deletedAt: true } } } });
        if (!complaint || (!user && !complaint.reporter.deletedAt && !complaint.target.deletedAt) || complaint.status === "open" || !complaint.resolvedAt || complaint.resolvedAt > cutoff()) return false;
        if (complaint?.bookingId) {
          if (complaint.bookingId !== link.bookingId) return false;
          const booking = await tx.booking.findUnique({ where: { id: complaint.bookingId }, select: { hasRetentionHold: true, complaints: { where: { status: "open" }, select: { id: true }, take: 1 } } });
          if (booking?.hasRetentionHold || booking?.complaints.length) return false;
        }
      } else if (!user) return false;
      await tx.adminAuditLog.delete({ where: { id } });
    }
    await writeAdminAuditLog({ actorUserId: gate.userId, action: "privacy.retention_record_deleted", meta: { kind, recordId: id } }, tx);
    return true;
  });
  return removed ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_eligible" }, { status: 409 });
  });
}
