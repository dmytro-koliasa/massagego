import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { parseCommunicationLanguages } from "@/lib/communication-languages";
import { SLOT_MS } from "@/lib/booking-constants";
import { createClientBookings } from "@/lib/create-client-booking";
import { requireClientSession } from "@/lib/client-session.server";
import {
  CLIENT_BOOKINGS_LIST_MAX_SPAN_MS,
  parseRequiredDateRange,
} from "@/lib/date-range";
import { logRouteError } from "@/lib/http/route-error";
import {
  rateLimitJsonResponse,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { resolveTimeZone } from "@/lib/masseur-time";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, RATE_LIMITS, rateLimitKey } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";
import { bookingCreateSchema, parseWithSchema } from "@/lib/validation";

function clientBookingErrorStatus(error: string): number {
  if (error === "forbidden") return 403;
  if (error === "masseur_not_found") return 404;
  if (
    error === "MASSEUR_NOT_READY" ||
    error === "BOOKING_WINDOW_EXCEEDED" ||
    error === "BOOKING_LEAD_TIME" ||
    error === "slot_unavailable" ||
    error === "slot_taken" ||
    error === "CLIENT_SLOT_OVERLAP" ||
    error === "CLIENT_BOOKING_LIMIT"
  ) {
    return 409;
  }
  return 400;
}

export async function GET(request: Request) {
  return withSafeRoute("GET /api/bookings", async () => {
  try {
    const client = await requireClientSession();
    if (!client.ok) return client.response;

    const { searchParams } = new URL(request.url);
    const range = parseRequiredDateRange(
      searchParams.get("from"),
      searchParams.get("to"),
      CLIENT_BOOKINGS_LIST_MAX_SPAN_MS,
    );
    if (!range.ok) {
      return NextResponse.json({ error: range.error }, { status: 400 });
    }

    const bookings = await prisma.booking.findMany({
      where: {
        clientUserId: client.userId,
        status: { not: "cancelled" },
        slotStart: {
          not: null,
          gte: range.from,
          lt: range.to,
        },
      },
      orderBy: { slotStart: "asc" },
      select: {
        id: true,
        bookingGroupId: true,
        slotStart: true,
        massageType: true,
        status: true,
        servicePlace: true,
        clientAddress: true,
        masseur: {
          select: {
            id: true,
            name: true,
            timezone: true,
            communicationLanguages: true,
            phone: true,
            deletedAt: true,
            blockedAt: true,
            cancelCutoffHours: true,
          },
        },
      },
    });

    return NextResponse.json({
      bookings: bookings.map((booking) => ({
        id: booking.id,
        groupId: booking.bookingGroupId,
        start: booking.slotStart!.toISOString(),
        end: new Date(booking.slotStart!.getTime() + SLOT_MS).toISOString(),
        massageType: booking.massageType,
        status: booking.status,
        servicePlace: booking.servicePlace,
        clientAddress: booking.clientAddress,
        masseur: {
          id: booking.masseur.id,
          name: booking.masseur.name,
          timezone: resolveTimeZone(booking.masseur.timezone),
          communicationLanguages: parseCommunicationLanguages(booking.masseur.communicationLanguages),
          phone: !booking.masseur.deletedAt && !booking.masseur.blockedAt && Date.now() < booking.slotStart!.getTime() + SLOT_MS ? booking.masseur.phone : null,
          cancelCutoffHours: booking.masseur.cancelCutoffHours,
        },
      })),
    });
  } catch (error) {
    logRouteError("bookings", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/bookings", async () => {
  try {
    const client = await requireClientSession();
    if (!client.ok) return client.response;

    const locale = resolveRequestLocale(request);
    const ipLimit = await checkRateLimit(
      rateLimitKey("booking-create:ip", getClientIp(request)),
      RATE_LIMITS.bookingCreate.limit,
      RATE_LIMITS.bookingCreate.windowMs,
    );
    if (!ipLimit.ok) {
      return rateLimitJsonResponse(ipLimit.retryAfterSec, locale);
    }

    const accountLimit = await checkRateLimit(
      rateLimitKey("booking-create:account", client.userId),
      RATE_LIMITS.bookingCreate.limit,
      RATE_LIMITS.bookingCreate.windowMs,
    );
    if (!accountLimit.ok) {
      return rateLimitJsonResponse(accountLimit.retryAfterSec, locale);
    }

    const body = await request.json();
    const parsed = parseWithSchema(bookingCreateSchema, body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const result = await createClientBookings({
      clientUserId: client.userId,
      input: parsed.data,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: clientBookingErrorStatus(result.error) },
      );
    }

    return NextResponse.json({
      bookings: result.bookings,
      groupId: result.groupId,
      timeZone: result.timeZone,
      cancelCutoffHours: result.cancelCutoffHours,
    }, { status: 201 });
  } catch (error) {
    logRouteError("bookings", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
