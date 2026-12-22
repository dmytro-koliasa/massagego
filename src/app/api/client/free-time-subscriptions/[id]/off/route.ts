import { NextResponse } from "next/server";
import { requireClientSession } from "@/lib/client-session.server";
import {
  FreeTimeError,
  switchOffFreeTimeSubscription,
} from "@/lib/free-time-subscriptions.server";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { withSafeRoute } from "@/lib/http/safe-route";
import { RATE_LIMITS } from "@/lib/rate-limit";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  return withSafeRoute("POST /api/client/free-time-subscriptions/[id]/off", async () => {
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

    const id = (await params).id.trim();
    if (!id || id.length > 64) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    try {
      await switchOffFreeTimeSubscription({ clientUserId: gate.userId, id });
      return NextResponse.json({ ok: true });
    } catch (error) {
      if (error instanceof FreeTimeError) {
        return NextResponse.json({ error: error.code }, { status: 404 });
      }
      logRouteError("POST /api/client/free-time-subscriptions/[id]/off", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}
