import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { logRouteError, withLogOperation } from "@/lib/http/route-error";
import { processNotificationOutbox } from "@/lib/notifications/outbox";

export async function GET(request: Request) {
  return withSafeRoute("GET /api/cron/notifications", async () => {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  return withLogOperation(async () => {
    try {
      const result = await processNotificationOutbox();
      return NextResponse.json({ ok: true, ...result });
    } catch (error) {
      logRouteError("cron/notifications", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
  });
}
