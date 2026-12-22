import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { processBookingCleanup } from "@/lib/booking-cleanup";
import { cleanupFreeTimeSubscriptions } from "@/lib/free-time-subscriptions.server";
import { authorizeCron } from "@/lib/cron-auth";
import { logRouteError, withLogOperation } from "@/lib/http/route-error";

export async function GET(request: Request) {
  return withSafeRoute("GET /api/cron/cleanup", async () => {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  return withLogOperation(async () => {
    try {
      const result = await processBookingCleanup();
      const freeTime = await cleanupFreeTimeSubscriptions();
      return NextResponse.json({ ok: true, ...result, freeTime });
    } catch (error) {
      logRouteError("cron/cleanup", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
  });
}
