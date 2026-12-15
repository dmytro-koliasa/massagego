import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { createMasseurBookings } from "@/lib/create-masseur-booking";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { masseurBookingCreateSchema, parseWithSchema } from "@/lib/validation";

function masseurBookingErrorStatus(error: string): number {
  if (error === "forbidden") return 403;
  if (error === "slot_taken" || error === "slot_unavailable") return 409;
  return 400;
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/masseur/bookings", async () => {
  try {
    const gate = await requireMasseurSession();
    if (!gate.ok) return gate.response;

    const limited = await enforceIpAccountRateLimit({
      request,
      userId: gate.userId,
      ipScope: "masseur-booking-create:ip",
      accountScope: "masseur-booking-create:account",
      ip: RATE_LIMITS.masseurBookingCreate,
      account: RATE_LIMITS.masseurBookingCreate,
      locale: resolveRequestLocale(request),
    });
    if (limited) return limited;

    const body = await request.json();
    const parsed = parseWithSchema(masseurBookingCreateSchema, body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const result = await createMasseurBookings({
      masseurId: gate.userId,
      input: parsed.data,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: masseurBookingErrorStatus(result.error) },
      );
    }

    return NextResponse.json(
      {
        booking: result.bookings[0],
        bookings: result.bookings,
      },
      { status: 201 },
    );
  } catch (error) {
    logRouteError("masseur/bookings", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
