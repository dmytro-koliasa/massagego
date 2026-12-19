import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { listOwnComplaints } from "@/lib/complaint-history";
import { createComplaint, createReviewComplaint } from "@/lib/complaints";
import {
  rateLimitJsonResponse,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { requirePortalUser } from "@/lib/portal-session.server";
import { isPublicPortal, PORTAL_REQUEST_HEADER } from "@/lib/portals";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS, rateLimitKey } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { parseWithSchema } from "@/lib/validation";
import { complaintCreateSchema } from "@/lib/validation/complaints";

/** The signed-in user's own complaints; the portal must be named explicitly. */
export async function GET(request: Request) {
  return withSafeRoute("GET /api/complaints", async () => {
    if (!isPublicPortal(request.headers.get(PORTAL_REQUEST_HEADER))) {
      return NextResponse.json({ error: "ambiguous_portal" }, { status: 409 });
    }
    const reporter = await requirePortalUser();
    if (!reporter.ok) return reporter.response;
    const cursor = new URL(request.url).searchParams.get("cursor");
    return NextResponse.json(await listOwnComplaints(reporter.userId, cursor), {
      headers: { "Cache-Control": "no-store" },
    });
  });
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/complaints", async () => {
  try {
    // Same dual-session gate as notifications / account APIs (#88 / #69).
    const reporter = await requirePortalUser();
    if (!reporter.ok) {
      return reporter.response;
    }

    const locale = resolveRequestLocale(request);
    const ipLimit = await checkRateLimit(
      rateLimitKey("complaint-create:ip", getClientIp(request)),
      RATE_LIMITS.complaintCreate.limit,
      RATE_LIMITS.complaintCreate.windowMs,
    );
    if (!ipLimit.ok) {
      return rateLimitJsonResponse(ipLimit.retryAfterSec, locale);
    }
    const accountLimit = await checkRateLimit(
      rateLimitKey("complaint-create:account", reporter.userId),
      RATE_LIMITS.complaintCreate.limit,
      RATE_LIMITS.complaintCreate.windowMs,
    );
    if (!accountLimit.ok) {
      return rateLimitJsonResponse(accountLimit.retryAfterSec, locale);
    }

    const body = await request.json();
    const parsed = parseWithSchema(complaintCreateSchema, body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const result = parsed.data.reviewId
      ? await createReviewComplaint(prisma, {
          reporterId: reporter.userId,
          reviewId: parsed.data.reviewId,
          category: parsed.data.category,
          body: parsed.data.body,
        })
      : await createComplaint(prisma, {
          reporterId: reporter.userId,
          reporterPortal: reporter.portal,
          bookingId: parsed.data.bookingId ?? "",
          category: parsed.data.category,
          body: parsed.data.body,
        });

    if (!result.ok) {
      const status =
        result.error === "booking_not_found" ||
        result.error === "no_relationship" ||
        result.error === "review_not_found"
          ? 404
          : result.error === "self"
            ? 403
            : result.error === "already_reported"
              ? 409
              : 400;
      return NextResponse.json({ error: result.error }, { status });
    }

    return NextResponse.json({ ok: true, id: result.id });
  } catch (error) {
    logRouteError("complaints", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
