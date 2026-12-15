import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { writeAdminAuditLog } from "@/lib/admin-audit";
import { requireAdmin } from "@/lib/admin-session.server";
import { prisma } from "@/lib/prisma";
import { parseWithSchema } from "@/lib/validation";
import { complaintAdminPatchSchema } from "@/lib/validation/complaints";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  return withSafeRoute("PATCH /api/admin/complaints/[id]", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = parseWithSchema(complaintAdminPatchSchema, body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const existing = await prisma.complaint.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      targetId: true,
      bookingId: true,
      reviewId: true,
      adminNote: true,
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const data: {
    status?: "open" | "resolved" | "dismissed";
    adminNote?: string | null;
    resolvedAt?: Date | null;
    resolvedById?: string | null;
  } = {};

  if (parsed.data.adminNote !== undefined) {
    data.adminNote = parsed.data.adminNote;
  }

  if (parsed.data.status !== undefined) {
    data.status = parsed.data.status;
    if (parsed.data.status === "open") {
      data.resolvedAt = null;
      data.resolvedById = null;
    } else {
      data.resolvedAt = new Date();
      data.resolvedById = gate.userId;
    }
  }

  if (parsed.data.hideReview !== undefined && !existing.reviewId) {
    return NextResponse.json({ error: "no_review" }, { status: 400 });
  }

  const statusChanged =
    parsed.data.status !== undefined &&
    parsed.data.status !== existing.status;
  const noteChanged =
    parsed.data.adminNote !== undefined &&
    (parsed.data.adminNote ?? null) !== (existing.adminNote ?? null);

  const updated = await prisma.$transaction(async (tx) => {
    if (existing.bookingId && statusChanged) {
      // Match the lock order used by cleanup before changing a complaint.
      await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${existing.bookingId} FOR UPDATE`;
    }
    const complaintSelect = {
      id: true,
      status: true,
      adminNote: true,
      resolvedAt: true,
    } as const;
    const row =
      Object.keys(data).length === 0
        ? await tx.complaint.findUniqueOrThrow({
            where: { id },
            select: complaintSelect,
          })
        : await tx.complaint.update({
            where: { id },
            data,
            select: complaintSelect,
          });
    if (statusChanged && parsed.data.status !== "open") {
      const details = await tx.complaint.findUniqueOrThrow({
        where: { id }, select: { reporter: { select: { deletedAt: true } }, target: { select: { deletedAt: true } } },
      });
      if (details.reporter.deletedAt || details.target.deletedAt) {
        await tx.complaint.update({ where: { id }, data: { body: "", adminNote: null } });
        row.adminNote = null;
      }
      if (existing.bookingId) {
        const booking = await tx.booking.findUnique({ where: { id: existing.bookingId }, select: {
          hasRetentionHold: true, cancelledBy: true,
          client: { select: { deletedAt: true } }, masseur: { select: { deletedAt: true } },
          complaints: { where: { status: "open" }, select: { id: true }, take: 1 },
        } });
        if (booking && !booking.hasRetentionHold && booking.complaints.length === 0 && (booking.client?.deletedAt || booking.masseur.deletedAt)) {
          const eraseReason = (booking.cancelledBy === "client" && booking.client?.deletedAt) || (booking.cancelledBy === "masseur" && booking.masseur.deletedAt);
          await tx.booking.update({ where: { id: existing.bookingId }, data: { note: null, ...(eraseReason ? { cancelReasonText: null } : {}) } });
        }
      }
    }
    if (parsed.data.hideReview !== undefined && existing.reviewId) {
      await tx.masseurReview.update({
        where: { id: existing.reviewId },
        data: { hiddenAt: parsed.data.hideReview ? new Date() : null },
      });
      await writeAdminAuditLog(
        {
          actorUserId: gate.userId,
          action: parsed.data.hideReview
            ? "complaint.hide_review"
            : "complaint.show_review",
          targetUserId: existing.targetId,
          meta: { complaintId: id, reviewId: existing.reviewId },
        },
        tx,
      );
    }
    if (statusChanged) {
      await writeAdminAuditLog(
        {
          actorUserId: gate.userId,
          action: `complaint.${parsed.data.status}`,
          targetUserId: existing.targetId,
          meta: { complaintId: id, from: existing.status },
        },
        tx,
      );
    } else if (noteChanged) {
      await writeAdminAuditLog(
        {
          actorUserId: gate.userId,
          action: "complaint.note",
          targetUserId: existing.targetId,
          meta: { complaintId: id, from: existing.status },
        },
        tx,
      );
    }
    return row;
  });

  return NextResponse.json({
    ok: true,
    complaint: {
      ...updated,
      resolvedAt: updated.resolvedAt?.toISOString() ?? null,
    },
  });
  });
}
