import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { logRouteError, withLogOperation } from "@/lib/http/route-error";
import { processFreeTimeSubscriptions } from "@/lib/free-time-subscriptions.server";
import { processNotificationOutbox } from "@/lib/notifications/outbox";

export async function GET(request: Request) {
  return withSafeRoute("GET /api/cron/notifications", async () => {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  return withLogOperation(async () => {
    try {
      const result = await processNotificationOutbox();
      // A failing subscription check must not stop outbox delivery (#386).
      const freeTime = await processFreeTimeSubscriptions().catch((error) => {
        logRouteError("cron/free-time", error);
        return null;
      });
      return NextResponse.json({ ok: true, ...result, freeTime });
    } catch (error) {
      logRouteError("cron/notifications", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
  });
}
