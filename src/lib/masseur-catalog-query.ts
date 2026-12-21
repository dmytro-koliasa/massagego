import "server-only";

import {
  catalogAvailabilityWindow,
  catalogMinHours,
} from "@/lib/catalog-availability";
import {
  EMPTY_CATALOG_FILTERS,
  type CatalogFilters,
} from "@/lib/catalog-filters";
import { cityDisplayName, cityFilterKey } from "@/lib/city";
import { cityGroupLabel, type CityGroup } from "@/lib/city-groups";
import { loadCityGroups } from "@/lib/city-groups.server";
import {
  availabilityLabelForNearest,
  compareMasseurCatalogOrder,
  findMasseursBookableIn,
  findNearestFreeSlots,
  listedMasseurWhere,
  type CatalogLocale,
} from "@/lib/masseur-catalog";
import { isExcludedCountryCode } from "@/lib/phone-countries";
import {
  parseProfessionLabels,
  type ProfessionLabelId,
} from "@/lib/profession-labels";
import { parseServicePlaces, type ServicePlaceId } from "@/lib/service-places";
import { prisma } from "@/lib/prisma";
import { averageToOneDecimal, roundAverageToHalf } from "@/lib/reviews/score";
import type { ReviewSummaryDto } from "@/lib/reviews/types";
import { CITY_MAX } from "@/lib/validation";
import type { Prisma } from "@/generated/prisma/client";

export const CATALOG_DEFAULT_PAGE_SIZE = 9;
export const CATALOG_MAX_PAGE_SIZE = 50;

const masseurSelect = {
  id: true,
  slug: true,
  name: true,
  image: true,
  descriptionEn: true,
  descriptionUk: true,
  yearsOfExperience: true,
  acceptsChildren: true,
  servicePlaces: true,
  professionLabels: true,
  city: true,
  cityPlaceId: true,
  cityCountryCode: true,
  cityNameEn: true,
  cityNameUk: true,
  timezone: true,
  bookingLeadHours: true,
  createdAt: true,
} as const;

export type MasseurCatalogCardDto = {
  id: string;
  slug: string | null;
  name: string | null;
  image: string | null;
  descriptionEn: string | null;
  descriptionUk: string | null;
  yearsOfExperience: number | null;
  acceptsChildren: boolean;
  servicePlaces: ServicePlaceId[];
  professionLabels: ProfessionLabelId[];
  city: string | null;
  cityPlaceId: string | null;
  cityCountryCode: string | null;
  cityNameEn: string | null;
  cityNameUk: string | null;
  createdAt: Date;
  cityLabel: string;
  nearestFreeAt: string | null;
  hasFreeTime: boolean;
  /**
   * Card status in both languages (#265): the client shows the one of the
   * current interface language, which can differ from `preferredLocale`.
   */
  availabilityLabels: Record<CatalogLocale, string>;
  /** Null when the masseur has no reviews. Absent stars are not a zero. */
  rating: ReviewSummaryDto | null;
  /** The signed-in client saved this masseur (#381). */
  favorite: boolean;
};

export type MasseurCatalogResult = {
  masseurs: MasseurCatalogCardDto[];
  page: number;
  pageSize: number;
  total: number;
  totalAll: number;
  totalPages: number;
  cities: Array<{
    value: string;
    label: string;
    /** The client shows the one of the current interface language. */
    labels: Record<CatalogLocale, string>;
  }>;
  cityFilter: string;
  defaultCityFilter: string;
  clientCityKey: string | null;
  clientCityLabel: string | null;
  /** The validated filters this result was computed for (#391). */
  filters: CatalogFilters;
};

export type CatalogQueryInput = {
  page?: number | string | null;
  pageSize?: number | string | null;
  city?: string | null;
  filters?: CatalogFilters;
};

/** Profile conditions the database can decide (#391); free time is checked later. */
function profileFilterWhere(filters: CatalogFilters): Prisma.UserWhereInput[] {
  const any = (field: "massageTypes" | "servicePlaces" | "communicationLanguages", ids: string[]) =>
    ids.length
      ? [{ OR: ids.map((id) => ({ [field]: { contains: JSON.stringify(id) } })) }]
      : [];
  return [
    ...any("massageTypes", filters.types),
    ...any("servicePlaces", filters.places),
    ...any("communicationLanguages", filters.langs),
    ...(filters.kids ? [{ acceptsChildren: true }] : []),
    ...(filters.q ? [{ name: { contains: filters.q, mode: "insensitive" as const } }] : []),
  ];
}

function cityFilterWhere(
  requested: string,
  idsOf: (placeId: string) => string[],
): Prisma.UserWhereInput | undefined {
  if (requested === "all" || !requested) return undefined;
  if (requested.startsWith("id:")) {
    return { cityPlaceId: { in: idsOf(requested.slice(3)) } };
  }
  if (requested.startsWith("name:")) {
    return { city: requested.slice(5) };
  }
  return { OR: [{ cityPlaceId: { in: idsOf(requested) } }, { city: requested }] };
}

export function normalizeCatalogQuery(
  input: CatalogQueryInput,
  defaults: { defaultFilterValue: string },
): { page: number; pageSize: number; requestedCity: string } {
  const pageRaw = Number(input.page ?? "1");
  const pageSizeRaw = Number(
    input.pageSize ?? String(CATALOG_DEFAULT_PAGE_SIZE),
  );
  const cityParam = input.city?.trim() ?? "";

  const page =
    Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;
  const pageSize = Number.isFinite(pageSizeRaw)
    ? Math.min(CATALOG_MAX_PAGE_SIZE, Math.max(1, Math.floor(pageSizeRaw)))
    : CATALOG_DEFAULT_PAGE_SIZE;

  const requested =
    cityParam && cityParam !== "all"
      ? cityParam.slice(0, CITY_MAX + 8)
      : cityParam === "all"
        ? "all"
        : defaults.defaultFilterValue;

  return { page, pageSize, requestedCity: requested };
}

/**
 * Shared masseur catalog query (#207 AD-2). Used by RSC seed and GET /api/masseurs.
 * Authorization must be enforced by the caller.
 */
export async function queryMasseurCatalog(options: {
  clientUserId: string;
  page?: number | string | null;
  pageSize?: number | string | null;
  city?: string | null;
  filters?: CatalogFilters;
}): Promise<MasseurCatalogResult> {
  const filters = options.filters ?? EMPTY_CATALOG_FILTERS;
  const clientUser = await prisma.user.findUnique({
    where: { id: options.clientUserId },
    select: {
      cityPlaceId: true,
      city: true,
      cityNameEn: true,
      cityNameUk: true,
      preferredLocale: true,
    },
  });

  const locale: CatalogLocale =
    clientUser?.preferredLocale === "uk" ? "uk" : "en";

  const defaultCityKey = clientUser
    ? cityFilterKey(clientUser).replace(/^id:/, "").replace(/^name:/, "")
    : "";
  const defaultFilterValue = clientUser?.cityPlaceId?.trim()
    ? `id:${clientUser.cityPlaceId.trim()}`
    : clientUser?.city?.trim()
      ? `name:${clientUser.city.trim()}`
      : "all";

  const { page, pageSize, requestedCity } = normalizeCatalogQuery(
    {
      page: options.page,
      pageSize: options.pageSize,
      city: options.city,
    },
    { defaultFilterValue },
  );

  const listedBase: Prisma.UserWhereInput = {
    portal: "masseur",
    ...listedMasseurWhere,
  };

  // One city can be stored under several place IDs (#403).
  const [cityGroups, listedByCity] = await Promise.all([
    loadCityGroups(
      [requestedCity, defaultFilterValue].map((value) => value.replace(/^id:/, "")),
    ),
    prisma.user.groupBy({
      by: ["cityPlaceId"],
      where: listedBase,
      _count: { _all: true },
    }),
  ]);
  const listedCount = new Map(
    listedByCity.map((row) => [row.cityPlaceId?.trim() ?? "", row._count._all]),
  );
  const groupById = new Map<string, CityGroup>(
    cityGroups.flatMap((group) => group.ids.map((id) => [id, group] as const)),
  );
  const idsOf = (placeId: string) => groupById.get(placeId)?.ids ?? [placeId];
  /** The ID that stands for the group: most listed masseurs, then smallest. */
  const representative = (ids: string[]) =>
    ids.reduce((best, id) =>
      (listedCount.get(id) ?? 0) > (listedCount.get(best) ?? 0) ? id : best,
    );
  const filterValue = (value: string) => {
    if (!value.startsWith("id:")) return value;
    return `id:${representative(idsOf(value.slice(3)))}`;
  };

  const cityWhere = cityFilterWhere(requestedCity, idsOf);
  const where: Prisma.UserWhereInput = {
    AND: [
      listedBase,
      ...(cityWhere ? [cityWhere] : []),
      ...profileFilterWhere(filters),
      ...(filters.fav
        ? [{ favoritedBy: { some: { clientUserId: options.clientUserId } } }]
        : []),
    ],
  };

  const [totalAll, rankingRows] = await Promise.all([
    prisma.user.count({ where: listedBase }),
    prisma.user.findMany({
      where,
      select: {
        id: true,
        timezone: true,
        bookingLeadHours: true,
        createdAt: true,
        servicePlaces: true,
        homeVisitMinHours: true,
      },
    }),
  ]);

  // Date and "next 7 days": keep masseurs with a bookable start in the window.
  const now = new Date();
  const withWindow = rankingRows.flatMap((masseur) => {
    const window = catalogAvailabilityWindow(filters, masseur.timezone, now);
    return window
      ? [{
          id: masseur.id,
          timezone: masseur.timezone,
          bookingLeadHours: masseur.bookingLeadHours,
          window,
          minHours: catalogMinHours(
            parseServicePlaces(masseur.servicePlaces),
            filters.places,
            masseur.homeVisitMinHours,
          ),
        }]
      : [];
  });
  const timeFiltered = filters.date !== null || filters.soon;
  const available = timeFiltered
    ? await findMasseursBookableIn(withWindow, now)
    : null;
  const candidates = available
    ? rankingRows.filter((masseur) => available.has(masseur.id))
    : rankingRows;

  const nearestById = await findNearestFreeSlots(
    candidates.map((masseur) => ({
      id: masseur.id,
      timezone: masseur.timezone,
      bookingLeadHours: masseur.bookingLeadHours,
    })),
  );

  const ranked = candidates
    .map((masseur) => {
      const nearestFreeAt = nearestById.get(masseur.id) ?? null;
      const hasFreeTime = nearestFreeAt !== null;
      return {
        id: masseur.id,
        timezone: masseur.timezone,
        createdAt: masseur.createdAt,
        nearestFreeAt,
        hasFreeTime,
        availabilityLabels: {
          en: availabilityLabelForNearest(
            nearestFreeAt,
            masseur.timezone,
            "en",
            now,
          ),
          uk: availabilityLabelForNearest(
            nearestFreeAt,
            masseur.timezone,
            "uk",
            now,
          ),
        },
      };
    })
    .sort((a, b) =>
      compareMasseurCatalogOrder(
        { hasFreeTime: a.hasFreeTime, createdAt: a.createdAt },
        { hasFreeTime: b.hasFreeTime, createdAt: b.createdAt },
      ),
    );

  const total = ranked.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageSlice = ranked.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );
  const pageIds = pageSlice.map((row) => row.id);

  const [pageCards, ratingGroups, favoriteRows] = await Promise.all([
    pageIds.length === 0
      ? Promise.resolve([])
      : prisma.user.findMany({
          where: { id: { in: pageIds } },
          select: masseurSelect,
        }),
    pageIds.length === 0
      ? Promise.resolve([])
      : prisma.masseurReview.groupBy({
          by: ["masseurId"],
          where: { masseurId: { in: pageIds }, hiddenAt: null },
          _sum: { stars: true },
          _count: { _all: true },
        }),
    pageIds.length === 0
      ? Promise.resolve([])
      : prisma.favoriteMasseur.findMany({
          where: {
            clientUserId: options.clientUserId,
            masseurUserId: { in: pageIds },
          },
          select: { masseurUserId: true },
        }),
  ]);
  const favoriteIds = new Set(favoriteRows.map((row) => row.masseurUserId));
  const cardById = new Map(pageCards.map((card) => [card.id, card]));
  const ratingById = new Map<string, ReviewSummaryDto>();
  for (const group of ratingGroups) {
    const count = group._count._all;
    const sum = group._sum.stars;
    if (count < 1 || sum == null) continue;
    ratingById.set(group.masseurId, {
      count,
      average: averageToOneDecimal(sum, count),
      drawing: roundAverageToHalf(sum / count),
    });
  }

  const cities = cityGroups
    .flatMap((group) => {
      if (!group.ids.some((id) => listedCount.has(id))) return [];
      if (group.countryCode && isExcludedCountryCode(group.countryCode)) {
        return [];
      }
      const labels = {
        en: cityGroupLabel(group.names, "en"),
        uk: cityGroupLabel(group.names, "uk"),
      };
      if (!labels[locale]) return [];
      return [
        { value: `id:${representative(group.ids)}`, label: labels[locale], labels },
      ];
    })
    .sort((a, b) =>
      a.label.localeCompare(b.label, locale === "uk" ? "uk" : "en", {
        sensitivity: "base",
      }),
    );

  return {
    masseurs: pageSlice.flatMap((row) => {
      const masseur = cardById.get(row.id);
      if (!masseur) return [];
      const { timezone, bookingLeadHours, servicePlaces, professionLabels, ...card } =
        masseur;
      void timezone;
      void bookingLeadHours;
      return [
        {
          ...card,
          servicePlaces: parseServicePlaces(servicePlaces),
          professionLabels: parseProfessionLabels(professionLabels),
          cityLabel: cityDisplayName(masseur, locale),
          nearestFreeAt: row.nearestFreeAt?.toISOString() ?? null,
          hasFreeTime: row.hasFreeTime,
          availabilityLabels: row.availabilityLabels,
          rating: ratingById.get(row.id) ?? null,
          favorite: favoriteIds.has(row.id),
        },
      ];
    }),
    page: safePage,
    pageSize,
    total,
    totalAll,
    totalPages,
    cities,
    cityFilter: filterValue(requestedCity) || "all",
    defaultCityFilter: filterValue(defaultFilterValue),
    clientCityKey: defaultCityKey || null,
    clientCityLabel: clientUser ? cityDisplayName(clientUser, locale) : null,
    filters,
  };
}

/** JSON-serializable catalog DTO for RSC → client (Date → ISO). */
export function serializeMasseurCatalog(
  result: MasseurCatalogResult,
): Omit<MasseurCatalogResult, "masseurs"> & {
  masseurs: Array<
    Omit<MasseurCatalogCardDto, "createdAt"> & { createdAt: string }
  >;
} {
  return {
    ...result,
    masseurs: result.masseurs.map((m) => ({
      ...m,
      createdAt:
        m.createdAt instanceof Date
          ? m.createdAt.toISOString()
          : String(m.createdAt),
    })),
  };
}
