import { NextResponse } from "next/server";
import { getCalendarExport } from "@/lib/calendar-export.server";
import { resolveRequestLocale } from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { withSafeRoute } from "@/lib/http/safe-route";
import { isPublicPortal } from "@/lib/portals";
import { requirePortalUser } from "@/lib/portal-session.server";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return withSafeRoute("GET /api/bookings/[id]/calendar.ics", async () => {
    try {
      const { searchParams } = new URL(request.url);
      const portalParam = searchParams.get("portal");
      const gate = await requirePortalUser({
        portal: isPublicPortal(portalParam) ? portalParam : null,
      });
      if (!gate.ok) return gate.response;
      const { id } = await context.params;
      if (!/^[a-z0-9]{1,64}$/i.test(id)) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      const result = await getCalendarExport(id, gate, resolveRequestLocale(request));
      if (!result.ok) {
        return NextResponse.json(
          { error: result.status === 404 ? "not_found" : "not_exportable" },
          { status: result.status, headers: { "Cache-Control": "private, no-store" } },
        );
      }
      return new Response(result.ics, {
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": 'attachment; filename="massage-session.ics"',
          "Cache-Control": "private, no-store",
        },
      });
    } catch (error) {
      logRouteError("bookings/calendar", error);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  });
}
