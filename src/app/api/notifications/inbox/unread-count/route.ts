import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { countUnreadInAppNotifications } from "@/lib/notifications/inbox";
import { requirePortalUser } from "@/lib/portal-session.server";

export async function GET() {
  return withSafeRoute("GET /api/notifications/inbox/unread-count", async () => {
  const gate = await requirePortalUser();
  if (!gate.ok) return gate.response;

  const count = await countUnreadInAppNotifications(gate.userId);
  return NextResponse.json({ count });
  });
}
