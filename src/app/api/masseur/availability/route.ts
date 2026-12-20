import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import {
  CALENDAR_AVAILABILITY_MAX_SPAN_MS,
  parseRequiredDateRange,
} from "@/lib/date-range";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import {
  applyMasseurSlotChanges,
  copyMasseurAvailabilityWeek,
  listMasseurAvailability,
  toggleMasseurAvailabilitySlot,
} from "@/lib/masseur-availability-store";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { parseWithSchema } from "@/lib/validation/common";
import { availabilityChangesBatchSchema } from "@/lib/validation/availability";

function statusForSlotError(error: string | undefined) {
  if (error === "slot_in_past" || error === "slot_booked" || error === "time_off") return 409;
  return 400;
}

export async function GET(request: Request) {
  return withSafeRoute("GET /api/masseur/availability", async () => {
  const gate = await requireMasseurSession({ withTimeZone: true });
  if (!gate.ok) return gate.response;

  const { searchParams } = new URL(request.url);
  const range = parseRequiredDateRange(
    searchParams.get("from"),
    searchParams.get("to"),
    CALENDAR_AVAILABILITY_MAX_SPAN_MS,
  );
  if (!range.ok) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }

  const payload = await listMasseurAvailability({
    masseurId: gate.userId,
    timeZone: gate.timeZone,
    from: range.from,
    to: range.to,
  });
  return NextResponse.json(payload);
  });
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/masseur/availability", async () => {
  const gate = await requireMasseurSession({ withTimeZone: true });
  if (!gate.ok) return gate.response;

  const limited = await enforceIpAccountRateLimit({
    request,
    userId: gate.userId,
    ipScope: "availability-write:ip",
    accountScope: "availability-write:account",
    ip: RATE_LIMITS.availabilityWrite,
    account: RATE_LIMITS.availabilityWrite,
    locale: resolveRequestLocale(request),
  });
  if (limited) return limited;

  try {
    const body = await request.json();

    if (Object.prototype.hasOwnProperty.call(body, "changes")) {
      const parsed = parseWithSchema(availabilityChangesBatchSchema, body);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      const result = await applyMasseurSlotChanges(
        gate.userId,
        gate.timeZone,
        parsed.data.changes,
      );
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error, start: result.start },
          { status: statusForSlotError(result.error) },
        );
      }
      return NextResponse.json({ ok: true, results: result.results });
    }

    const startRaw = typeof body.start === "string" ? body.start : "";
    if (!startRaw) {
      return NextResponse.json({ error: "invalid_start" }, { status: 400 });
    }

    const result = await toggleMasseurAvailabilitySlot(
      gate.userId,
      gate.timeZone,
      startRaw,
    );
    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: statusForSlotError(result.error) },
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    logRouteError("masseur/availability", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}

export async function PUT(request: Request) {
  return withSafeRoute("PUT /api/masseur/availability", async () => {
  const gate = await requireMasseurSession({ withTimeZone: true });
  if (!gate.ok) return gate.response;

  const limited = await enforceIpAccountRateLimit({
    request,
    userId: gate.userId,
    ipScope: "availability-write:ip",
    accountScope: "availability-write:account",
    ip: RATE_LIMITS.availabilityWrite,
    account: RATE_LIMITS.availabilityWrite,
    locale: resolveRequestLocale(request),
  });
  if (limited) return limited;

  try {
    const body = (await request.json()) as {
      from?: unknown;
      to?: unknown;
      weeksAhead?: unknown;
      template?: unknown;
    };
    const result = await copyMasseurAvailabilityWeek(
      gate.userId,
      gate.timeZone,
      body,
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: statusForSlotError(result.error) },
      );
    }
    return NextResponse.json({
      ok: true,
      weeksAhead: result.weeksAhead,
      copiedSlots: result.copiedSlots,
    });
  } catch (error) {
    logRouteError("masseur/availability", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
