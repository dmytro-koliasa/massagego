import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { blockUserAndCancelSessions } from "@/lib/admin-block-user";
import { requireAdmin } from "@/lib/admin-session.server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

/** Read-only preview; the blocking transaction will re-evaluate these rows. */
export async function GET(_request: Request, context: RouteContext) {
  return withSafeRoute("GET /api/admin/users/[id]/block", async () => {
    const gate = await requireAdmin();
    if (!gate.ok) return gate.response;
    const { id } = await context.params;
    const target = await prisma.user.findUnique({
      where: { id },
      select: { portal: true, deletedAt: true },
    });
    if (!target || target.deletedAt || (target.portal !== "client" && target.portal !== "masseur")) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const where = {
      ...(target.portal === "client" ? { clientUserId: id } : { masseurId: id }),
      status: "confirmed" as const,
      slotStart: { gt: new Date() },
    };
    const [count, manualCount, closest] = await Promise.all([
      prisma.booking.count({ where }),
      target.portal === "masseur" ? prisma.booking.count({ where: { ...where, clientUserId: null } }) : 0,
      prisma.booking.findFirst({ where, orderBy: { slotStart: "asc" }, select: { slotStart: true, masseur: { select: { timezone: true } } } }),
    ]);
    return NextResponse.json({ count, manualCount, closest: closest?.slotStart ? { time: closest.slotStart.toISOString(), timeZone: closest.masseur.timezone } : null }, { headers: { "Cache-Control": "no-store" } });
  });
}

export async function POST(_request: Request, context: RouteContext) {
  return withSafeRoute("POST /api/admin/users/[id]/block", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  if (id === gate.userId) {
    return NextResponse.json({ error: "cannot_block_self" }, { status: 400 });
  }

  const result = await blockUserAndCancelSessions(id, gate.userId);
  if (result.kind === "not_found") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (result.kind === "invalid_portal") {
    return NextResponse.json({ error: "cannot_block_admin" }, { status: 400 });
  }
  if (result.kind === "already") {
    return NextResponse.json({ ok: true, already: true });
  }
  if (result.portal === "masseur") {
    const { revalidatePublicMasseurPaths } = await import(
      "@/lib/seo/revalidate-public-masseur"
    );
    revalidatePublicMasseurPaths(result.slug);
  }

  return NextResponse.json({ ok: true, blockedAt: result.blockedAt.toISOString(), cancelledCount: result.cancelledCount, contactCount: result.contactCount });
  });
}
