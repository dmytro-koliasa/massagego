import "server-only";

import { groupCities, type CityGroup } from "@/lib/city-groups";
import { prisma } from "@/lib/prisma";

/** City groups over every non-deleted client and masseur; not cached (#403). */
export async function loadCityGroups(): Promise<CityGroup[]> {
  const rows = await prisma.user.groupBy({
    by: [
      "portal",
      "city",
      "cityPlaceId",
      "cityCountryCode",
      "cityNameEn",
      "cityNameUk",
      "cityLat",
      "cityLon",
    ],
    where: {
      portal: { in: ["client", "masseur"] },
      deletedAt: null,
      cityPlaceId: { not: null },
    },
    _count: { _all: true },
  });

  return groupCities(
    rows.flatMap((row) => {
      const placeId = row.cityPlaceId?.trim();
      if (!placeId) return [];
      const names = [row.cityNameEn, row.cityNameUk].filter(
        (name): name is string => Boolean(name?.trim()),
      );
      return [
        {
          placeId,
          countryCode: row.cityCountryCode,
          lat: row.cityLat,
          lon: row.cityLon,
          names: names.length ? names : row.city ? [row.city] : [],
          clients: row.portal === "client" ? row._count._all : 0,
          masseurs: row.portal === "masseur" ? row._count._all : 0,
        },
      ];
    }),
  );
}
