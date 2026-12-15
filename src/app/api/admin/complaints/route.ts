import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-session.server";
import { prisma } from "@/lib/prisma";

const FILTERS = ["all", "open", "resolved", "dismissed"] as const;

export async function GET(request: Request) {
  return withSafeRoute("GET /api/admin/complaints", async () => {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;

  const { searchParams } = new URL(request.url);
  const filterRaw = searchParams.get("filter") ?? "open";
  const filter = FILTERS.includes(filterRaw as (typeof FILTERS)[number])
    ? (filterRaw as (typeof FILTERS)[number])
    : "open";

  const complaints = await prisma.complaint.findMany({
    where: filter === "all" ? undefined : { status: filter },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      category: true,
      body: true,
      status: true,
      adminNote: true,
      bookingId: true,
      review: {
        select: {
          id: true,
          stars: true,
          body: true,
          hiddenAt: true,
          reply: { select: { body: true } },
        },
      },
      createdAt: true,
      resolvedAt: true,
      reporter: {
        select: {
          id: true,
          portal: true,
          email: true,
          name: true,
        },
      },
      target: {
        select: {
          id: true,
          portal: true,
          email: true,
          name: true,
          blockedAt: true,
        },
      },
    },
  });

  return NextResponse.json({
    complaints: complaints.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      review: row.review
        ? {
            id: row.review.id,
            stars: row.review.stars,
            body: row.review.body,
            replyBody: row.review.reply?.body ?? null,
            hiddenAt: row.review.hiddenAt?.toISOString() ?? null,
          }
        : null,
      target: {
        ...row.target,
        blockedAt: row.target.blockedAt?.toISOString() ?? null,
      },
    })),
  });
  });
}
