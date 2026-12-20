import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-session.server";
import { suspiciousCityPairs, type CityGroup } from "@/lib/city-groups";
import { loadCityGroups } from "@/lib/city-groups.server";
import { withSafeRoute } from "@/lib/http/safe-route";

/** Read-only check of the city matching rule (#403). No personal data. */
export async function GET() {
  return withSafeRoute("GET /api/admin/cities", async () => {
    const gate = await requireAdmin();
    if (!gate.ok) return gate.response;

    const groups = await loadCityGroups();
    const view = (group: CityGroup) => ({
      ids: group.ids,
      countryCode: group.countryCode,
      names: group.names.map((n) => n.name).sort(),
      coordinates: [
        ...new Set(group.points.map((p) => `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`)),
      ],
      clients: group.clients,
      masseurs: group.masseurs,
    });

    return NextResponse.json({
      merged: groups
        .filter((group) => group.ids.length > 1 || group.names.length > 1)
        .map(view),
      suspicious: suspiciousCityPairs(groups).map(([a, b]) => [view(a), view(b)]),
    });
  });
}
