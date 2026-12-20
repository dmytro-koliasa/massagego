import { NextResponse } from "next/server";
import { enforceIpAccountRateLimit, resolveRequestLocale } from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { withSafeRoute } from "@/lib/http/safe-route";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { resolveTimeZone } from "@/lib/masseur-time";
import { RATE_LIMITS } from "@/lib/rate-limit";
import { listTimeOff, removeTimeOff, saveTimeOff } from "@/lib/time-off";
import { parseWithSchema } from "@/lib/validation/common";
import { timeOffSchema } from "@/lib/validation/time-off";

function limit(request: Request, userId: string) {
  return enforceIpAccountRateLimit({
    request,
    userId,
    ipScope: "time-off-write:ip",
    accountScope: "time-off-write:account",
    ip: RATE_LIMITS.availabilityWrite,
    account: RATE_LIMITS.availabilityWrite,
    locale: resolveRequestLocale(request),
  });
}

export async function GET() {
  return withSafeRoute("GET /api/masseur/time-off", async () => {
    try {
      const gate = await requireMasseurSession({ withTimeZone: true });
      if (!gate.ok) return gate.response;
      const periods = await listTimeOff(gate.userId, new Date());
      return NextResponse.json(
        { timeZone: resolveTimeZone(gate.timeZone), periods },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      logRouteError("masseur/time-off", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}

export async function POST(request: Request) {
  return withSafeRoute("POST /api/masseur/time-off", async () => {
    try {
      const gate = await requireMasseurSession({ withTimeZone: true });
      if (!gate.ok) return gate.response;
      const limited = await limit(request, gate.userId);
      if (limited) return limited;

      const parsed = parseWithSchema(timeOffSchema, await request.json().catch(() => null));
      if (!parsed.ok) return NextResponse.json({ error: "invalid_period" }, { status: 400 });
      const { preview, id, ...input } = parsed.data;

      const result = await saveTimeOff({
        masseurId: gate.userId,
        timeZone: resolveTimeZone(gate.timeZone),
        input,
        preview,
        id,
      });
      if (result.ok) return NextResponse.json(result);
      const status = result.error === "invalid_period" ? 400 : result.error === "not_found" ? 404 : 409;
      return NextResponse.json({ error: result.error, conflicts: result.conflicts }, { status });
    } catch (error) {
      logRouteError("masseur/time-off", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}

export async function DELETE(request: Request) {
  return withSafeRoute("DELETE /api/masseur/time-off", async () => {
    try {
      const gate = await requireMasseurSession();
      if (!gate.ok) return gate.response;
      const limited = await limit(request, gate.userId);
      if (limited) return limited;
      const id = new URL(request.url).searchParams.get("id") ?? "";
      if (!id || !(await removeTimeOff(gate.userId, id))) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    } catch (error) {
      logRouteError("masseur/time-off", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}
