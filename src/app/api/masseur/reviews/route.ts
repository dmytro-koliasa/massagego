import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { requireMasseurSession } from "@/lib/masseur-session.server";
import { logRouteError } from "@/lib/http/route-error";
import { listMasseurReviews } from "@/lib/reviews/queries";

export async function GET() {
  return withSafeRoute("GET /api/masseur/reviews", async () => {
  const gate = await requireMasseurSession({ withTimeZone: true });
  if (!gate.ok) return gate.response;
  try {
    const list = await listMasseurReviews(gate.userId, {
      timeZone: gate.timeZone,
      viewerId: null,
    });
    return NextResponse.json({ list });
  } catch (error) {
    logRouteError("GET /api/masseur/reviews", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
