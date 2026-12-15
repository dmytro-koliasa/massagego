import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { markAllInAppNotificationsRead } from "@/lib/notifications/inbox";
import { requirePortalUser } from "@/lib/portal-session.server";

export async function POST() {
  return withSafeRoute("POST /api/notifications/inbox/mark-all-read", async () => {
  const gate = await requirePortalUser();
  if (!gate.ok) return gate.response;

  const result = await markAllInAppNotificationsRead({ userId: gate.userId });
  return NextResponse.json(result);
  });
}
