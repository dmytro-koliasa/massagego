import { withSafeRoute } from "@/lib/http/safe-route";
import { NextResponse } from "next/server";
import { auth } from "@/auth/client";
import { parseCatalogFilters } from "@/lib/catalog-filters";
import { queryMasseurCatalog } from "@/lib/masseur-catalog-query";
import { userHasPortal } from "@/lib/portals.server";

export async function GET(request: Request) {
  return withSafeRoute("GET /api/masseurs", async () => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const allowed = await userHasPortal(session.user.id, "client");
  if (!allowed) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const result = await queryMasseurCatalog({
    clientUserId: session.user.id,
    page: searchParams.get("page"),
    pageSize: searchParams.get("pageSize"),
    city: searchParams.get("city"),
    filters: parseCatalogFilters(Object.fromEntries(searchParams)),
  });

  return NextResponse.json(result);
  });
}
