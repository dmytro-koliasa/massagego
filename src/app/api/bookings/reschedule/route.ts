import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { requireClientSession } from "@/lib/client-session.server";
import { logRouteError } from "@/lib/http/route-error";
import {
  rateLimitJsonResponse,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { rescheduleClientBooking } from "@/lib/reschedule-booking";
import { checkRateLimit, RATE_LIMITS, rateLimitKey } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { bookingRescheduleSchema, parseWithSchema } from "@/lib/validation";

function errorStatus(error: string): number {
  if (error === "forbidden") return 403;
  if (error === "not_found" || error === "masseur_not_found") return 404;
  if (
    error === "MASSEUR_NOT_READY" ||
    error === "BOOKING_WINDOW_EXCEEDED" ||
    error === "BOOKING_LEAD_TIME" ||
    error === "slot_unavailable" ||
    error === "slot_taken" ||
    error === "CLIENT_SLOT_OVERLAP" ||
    error === "CLIENT_BOOKING_LIMIT" ||
    error === "CANCEL_CUTOFF_PASSED" ||
    error === "booking_not_active" ||
    error === "REQUEST_SUPERSEDED"
  ) {
    return 409;
  }
  return 400;
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/bookings/reschedule", async () => {
    try {
      const client = await requireClientSession();
      if (!client.ok) return client.response;

      const locale = resolveRequestLocale(request);
      const ipLimit = await checkRateLimit(
        rateLimitKey("booking-reschedule:ip", getClientIp(request)),
        RATE_LIMITS.bookingReschedule.limit,
        RATE_LIMITS.bookingReschedule.windowMs,
      );
      if (!ipLimit.ok) return rateLimitJsonResponse(ipLimit.retryAfterSec, locale);
      const accountLimit = await checkRateLimit(
        rateLimitKey("booking-reschedule:account", client.userId),
        RATE_LIMITS.bookingReschedule.limit,
        RATE_LIMITS.bookingReschedule.windowMs,
      );
      if (!accountLimit.ok) {
        return rateLimitJsonResponse(accountLimit.retryAfterSec, locale);
      }

      const body = await request.json().catch(() => null);
      const parsed = parseWithSchema(bookingRescheduleSchema, body);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }

      const result = await rescheduleClientBooking({
        clientUserId: client.userId,
        bookingId: parsed.data.bookingId,
        requestId: parsed.data.requestId,
        slotStarts: parsed.data.slotStarts,
      });
      if (!result.ok) {
        return NextResponse.json(
          {
            error: result.error,
            ...(result.masseurPhone !== undefined
              ? { masseurPhone: result.masseurPhone }
              : {}),
          },
          { status: errorStatus(result.error) },
        );
      }
      return NextResponse.json({
        bookings: result.bookings,
        groupId: result.groupId,
        timeZone: result.timeZone,
        cancelCutoffHours: result.cancelCutoffHours,
        repeated: result.repeated,
      });
    } catch (error) {
      logRouteError("bookings/reschedule", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}
