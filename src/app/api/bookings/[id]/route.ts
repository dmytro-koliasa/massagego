import { NextResponse } from "next/server";
import { withSafeRoute } from "@/lib/http/safe-route";
import { requirePortalUser } from "@/lib/portal-session.server";
import { getSessionDetails } from "@/lib/session-details.server";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return withSafeRoute("GET /api/bookings/[id]", async () => {
    const gate = await requirePortalUser();
    if (!gate.ok) return gate.response;
    const { id } = await context.params;
    if (!/^[a-z0-9]{1,64}$/i.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const session = await getSessionDetails(id, gate);
    if (!session) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ session }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
