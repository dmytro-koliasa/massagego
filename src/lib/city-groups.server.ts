import "server-only";

import { groupCities, type CityGroup, type CityRecord } from "@/lib/city-groups";
import { listedMasseurWhere } from "@/lib/masseur-catalog";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

const select = {
  id: true,
  portal: true,
  city: true,
  cityPlaceId: true,
  cityCountryCode: true,
  cityNameEn: true,
  cityNameUk: true,
  cityLat: true,
  cityLon: true,
} as const;

type Row = Prisma.UserGetPayload<{ select: typeof select }>;

function toRecords(rows: Row[], listed: boolean): CityRecord[] {
  return rows.flatMap((row) => {
    const placeId = row.cityPlaceId?.trim();
    if (!placeId) return [];
    const names = [row.cityNameEn, row.cityNameUk].filter((name): name is string =>
      Boolean(name?.trim()),
    );
    return [
      {
        placeId,
        countryCode: row.cityCountryCode,
        lat: row.cityLat,
        lon: row.cityLon,
        names: names.length ? names : row.city ? [row.city] : [],
        clients: row.portal === "client" ? 1 : 0,
        masseurs: row.portal === "masseur" ? 1 : 0,
        listed,
      },
    ];
  });
}

/**
 * City groups, not cached (#403). The catalog passes the IDs it was asked
 * about, so it never reads every user; the admin report passes nothing and
 * gets all non-deleted clients and masseurs.
 */
export async function loadCityGroups(requestedIds?: string[]): Promise<CityGroup[]> {
  const listed = await prisma.user.findMany({
    where: { portal: "masseur", ...listedMasseurWhere },
    select,
  });
  const others = await prisma.user.findMany({
    where: {
      portal: { in: ["client", "masseur"] },
      deletedAt: null,
      cityPlaceId: requestedIds ? { in: requestedIds } : { not: null },
      id: { notIn: listed.map((row) => row.id) },
    },
    select,
  });
  return groupCities([...toRecords(listed, true), ...toRecords(others, false)]);
}
