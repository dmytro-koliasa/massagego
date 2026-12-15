import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { requireClientSession } from "@/lib/client-session.server";
import { getPublicMasseurSocialLinks } from "@/lib/public-masseur-social-links";
import { logRouteError } from "@/lib/http/route-error";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

/**
 * Signed-in clients only (#310): full social URLs for a public masseur card.
 * Guests must never receive this payload (use network ids from the public DTO).
 */
export async function GET(_request: Request, context: RouteContext) {
  return withSafeRoute("GET /api/masseurs/by-slug/[slug]/social-links", async () => {
  const client = await requireClientSession();
  if (!client.ok) return client.response;

  try {
    const { slug } = await context.params;
    const links = await getPublicMasseurSocialLinks(slug);
    if (links === null) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ links });
  } catch (error) {
    logRouteError("masseurs/by-slug/social-links GET", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  });
}
