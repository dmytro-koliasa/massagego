/**
 * One city may be stored under several Nominatim `place_id` values, which are not
 * persistent (#403). Groups are computed from stored rows; nothing is rewritten.
 * Catalog and admin section share this rule (specs/055-city-identity).
 */
import type { Locale } from "@/lib/i18n";

export const CITY_MATCH_KM = 1;
export const CITY_SUSPICIOUS_KM = 10;

export type CityRecord = {
  placeId: string;
  countryCode: string | null;
  lat: number | null;
  lon: number | null;
  names: string[];
  clients: number;
  masseurs: number;
  /** From a masseur shown in the catalog. */
  listed: boolean;
};

export type CityName = { name: string; count: number };
export type CityPoint = { lat: number; lon: number };

export type CityGroup = {
  ids: string[];
  countryCode: string;
  names: CityName[];
  points: CityPoint[];
  clients: number;
  masseurs: number;
};

function distanceKm(a: CityPoint, b: CityPoint): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function near(a: CityPoint[], b: CityPoint[], km: number): boolean {
  return a.some((p) => b.some((q) => distanceKm(p, q) <= km));
}

const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

type Node = {
  id: string;
  countryCode: string;
  names: Map<string, number>;
  points: CityPoint[];
  clients: number;
  masseurs: number;
  listed: boolean;
};
function nearestKm(a: CityPoint[], b: CityPoint[]): number {
  return Math.min(Infinity, ...a.flatMap((p) => b.map((q) => distanceKm(p, q))));
}

function toNodes(records: CityRecord[]): Node[] {
  const listedIds = new Set(records.filter((r) => r.listed).map((r) => r.placeId));
  const nodes = new Map<string, Node>();
  for (const row of records) {
    const node: Node = nodes.get(row.placeId) ?? {
      id: row.placeId,
      countryCode: "",
      names: new Map(),
      points: [],
      clients: 0,
      masseurs: 0,
      listed: listedIds.has(row.placeId),
    };
    nodes.set(row.placeId, node);
    node.clients += row.clients;
    node.masseurs += row.masseurs;
    // A listed ID takes its location and names from listed masseurs only.
    if (node.listed && !row.listed) continue;
    const countryCode = row.countryCode?.trim().toUpperCase() ?? "";
    node.countryCode ||= countryCode;
    for (const name of new Set(row.names.map((n) => n.trim()).filter(Boolean))) {
      node.names.set(name, (node.names.get(name) ?? 0) + row.clients + row.masseurs);
    }
    if (
      countryCode &&
      row.lat != null &&
      row.lon != null &&
      !node.points.some((p) => p.lat === row.lat && p.lon === row.lon)
    ) {
      node.points.push({ lat: row.lat, lon: row.lon });
    }
  }
  return [...nodes.values()].sort((a, b) => compareIds(a.id, b.id));
}

/** Same country and centres at most 1 km apart, chained. */
function cluster(nodes: Node[]): Node[][] {
  const parent = nodes.map((_, i) => i);
  const root = (i: number): number =>
    parent[i] === i ? i : (parent[i] = root(parent[i]!));
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      if (a.countryCode !== b.countryCode) continue;
      if (near(a.points, b.points, CITY_MATCH_KM)) parent[root(j)] = root(i);
    }
  }
  const members = new Map<number, Node[]>();
  nodes.forEach((node, i) => {
    const key = root(i);
    members.set(key, [...(members.get(key) ?? []), node]);
  });
  return [...members.values()];
}

/**
 * Names are not compared. City data comes from the browser, so only listed
 * masseurs' cities link to each other and name a group. Any other ID may join
 * the nearest such group, but never connects two of them.
 */
export function groupCities(records: CityRecord[]): CityGroup[] {
  const nodes = toNodes(records);
  const groups = cluster(nodes.filter((node) => node.listed)).map((members) => ({
    members,
    named: members,
    points: members.flatMap((node) => node.points),
  }));

  const rest: Node[] = [];
  for (const node of nodes.filter((n) => !n.listed)) {
    let best: (typeof groups)[number] | undefined;
    let bestKm = Infinity;
    for (const group of groups) {
      if (group.named[0]!.countryCode !== node.countryCode) continue;
      const km = nearestKm(node.points, group.points);
      if (km < bestKm) [best, bestKm] = [group, km];
    }
    if (best && bestKm <= CITY_MATCH_KM) best.members = [...best.members, node];
    else rest.push(node);
  }
  for (const members of cluster(rest)) {
    groups.push({ members, named: members, points: members.flatMap((n) => n.points) });
  }

  return groups
    .map(({ members, named, points }) => {
      const names = new Map<string, number>();
      for (const node of named) {
        for (const [name, count] of node.names) {
          names.set(name, (names.get(name) ?? 0) + count);
        }
      }
      return {
        ids: members.map((node) => node.id).sort(compareIds),
        countryCode: named[0]!.countryCode,
        names: [...names].map(([name, count]) => ({ name, count })),
        points,
        clients: members.reduce((sum, node) => sum + node.clients, 0),
        masseurs: members.reduce((sum, node) => sum + node.masseurs, 0),
      };
    })
    .sort((a, b) => compareIds(a.ids[0]!, b.ids[0]!));
}

/** A stored name in the script of the language, else the most common name. */
export function cityGroupLabel(names: CityName[], locale: Locale): string {
  const script = locale === "uk" ? /\p{Script=Cyrillic}/u : /\p{Script=Latin}/u;
  const ranked = [...names].sort(
    (a, b) => b.count - a.count || compareIds(a.name, b.name),
  );
  return (ranked.find((n) => script.test(n.name)) ?? ranked[0])?.name ?? "";
}

/** Same-named places in one country, 10 km apart at most, that were not merged. */
export function suspiciousCityPairs(
  groups: CityGroup[],
): Array<[CityGroup, CityGroup]> {
  const keys = groups.map(
    (group) => new Set(group.names.map((n) => n.name.trim().toLocaleLowerCase())),
  );
  const pairs: Array<[CityGroup, CityGroup]> = [];
  for (let i = 0; i < groups.length; i += 1) {
    for (let j = i + 1; j < groups.length; j += 1) {
      const a = groups[i]!;
      const b = groups[j]!;
      if (a.countryCode !== b.countryCode) continue;
      if (![...keys[i]!].some((name) => keys[j]!.has(name))) continue;
      if (near(a.points, b.points, CITY_SUSPICIOUS_KM)) pairs.push([a, b]);
    }
  }
  return pairs;
}
