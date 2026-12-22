import { NextResponse } from "next/server";
import { requireClientSession } from "@/lib/client-session.server";
import {
  FreeTimeError,
  listFreeTimeSubscriptions,
  saveFreeTimeSubscription,
} from "@/lib/free-time-subscriptions.server";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { withSafeRoute } from "@/lib/http/safe-route";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { freeTimeSubscriptionSchema } from "@/lib/validation";

const STATUS = {
  forbidden: 403,
  not_found: 404,
  limit_reached: 409,
  invalid_dates: 400,
  home_visit_unavailable: 400,
} as const;

export async function GET(request: Request) {
  return withSafeRoute("GET /api/client/free-time-subscriptions", async () => {
    const gate = await requireClientSession();
    if (!gate.ok) return gate.response;
    try {
      const masseurId = new URL(request.url).searchParams.get("masseurId")?.slice(0, 64);
      const subscriptions = await listFreeTimeSubscriptions(gate.userId, {
        masseurId: masseurId || undefined,
      });
      return NextResponse.json({ subscriptions });
    } catch (error) {
      logRouteError("GET /api/client/free-time-subscriptions", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/client/free-time-subscriptions", async () => {
    const gate = await requireClientSession();
    if (!gate.ok) return gate.response;

    const limited = await enforceIpAccountRateLimit({
      request,
      userId: gate.userId,
      ipScope: "free-time-write:ip",
      accountScope: "free-time-write:account",
      ip: RATE_LIMITS.freeTimeWriteIp,
      account: RATE_LIMITS.freeTimeWriteAccount,
      locale: resolveRequestLocale(request),
    });
    if (limited) return limited;

    const body: unknown = await request.json().catch(() => null);
    const parsed = freeTimeSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }
    try {
      const subscription = await saveFreeTimeSubscription({
        clientUserId: gate.userId,
        input: parsed.data,
      });
      return NextResponse.json({ subscription });
    } catch (error) {
      if (error instanceof FreeTimeError) {
        return NextResponse.json({ error: error.code }, { status: STATUS[error.code] });
      }
      logRouteError("POST /api/client/free-time-subscriptions", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}
