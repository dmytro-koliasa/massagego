import { describe, expect, it } from "vitest";
import {
  cityGroupLabel,
  groupCities,
  suspiciousCityPairs,
  type CityRecord,
} from "@/lib/city-groups";

function record(over: Partial<CityRecord> & { placeId: string }): CityRecord {
  return {
    countryCode: "UA",
    lat: 50.45,
    lon: 30.523,
    names: ["Kyiv"],
    clients: 0,
    masseurs: 1,
    listed: true,
    ...over,
  };
}

/** About `km` kilometres north of the default point. */
const north = (km: number) => 50.45 + km / 111.195;

const ids = (records: CityRecord[]) => groupCities(records).map((group) => group.ids);

describe("groupCities (#403)", () => {
  it("merges two IDs of one city whatever the language of the name", () => {
    const groups = groupCities([
      record({ placeId: "2", names: ["Київ"] }),
      record({ placeId: "1", names: ["Kyiv"], lat: north(0.5) }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ ids: ["1", "2"], countryCode: "UA", clients: 0, masseurs: 2 });
  });

  it("keeps places further than 1 km apart, even with the same name", () => {
    expect(ids([record({ placeId: "1" }), record({ placeId: "2", lat: north(1.2) })])).toEqual([["1"], ["2"]]);
  });

  it("never merges across countries", () => {
    expect(ids([record({ placeId: "1" }), record({ placeId: "2", countryCode: "PL" })])).toEqual([["1"], ["2"]]);
  });

  it("merges a chain into one group", () => {
    expect(
      ids([
        record({ placeId: "1" }),
        record({ placeId: "3", lat: north(1.6) }),
        record({ placeId: "2", lat: north(0.8) }),
      ]),
    ).toEqual([["1", "2", "3"]]);
  });

  it("does not compare records without coordinates or country", () => {
    expect(
      ids([
        record({ placeId: "1" }),
        record({ placeId: "2", lat: null, lon: null }),
        record({ placeId: "3", countryCode: null }),
      ]),
    ).toEqual([["1"], ["2"], ["3"]]);
  });

  it("adds up rows of one ID", () => {
    const [group] = groupCities([
      record({ placeId: "1", clients: 2, masseurs: 0 }),
      record({ placeId: "1", names: ["Київ"], lat: null, lon: null }),
    ]);
    expect(group).toMatchObject({ ids: ["1"], clients: 2, masseurs: 1 });
    expect(group.names.map((n) => n.name).sort()).toEqual(["Kyiv", "Київ"]);
  });
});

describe("groupCities trusts only listed masseurs for names and links", () => {
  const unlisted = { listed: false, clients: 1, masseurs: 0 };

  it("lets another ID join one group without naming it", () => {
    const [group] = groupCities([
      record({ placeId: "1" }),
      record({ placeId: "2", names: ["Spoof"], lat: north(0.5), ...unlisted }),
      record({ placeId: "1", names: ["Спам"], ...unlisted }),
    ]);
    expect(group).toMatchObject({ ids: ["1", "2"], clients: 2, masseurs: 1 });
    expect(group.names).toEqual([{ name: "Kyiv", count: 1 }]);
  });

  it("does not let an unlisted record chain two cities", () => {
    expect(
      ids([
        record({ placeId: "1" }),
        record({ placeId: "3", lat: north(1.6) }),
        record({ placeId: "2", lat: north(0.7), ...unlisted }),
      ]),
    ).toEqual([["1", "2"], ["3"]]);
  });
});

describe("cityGroupLabel (#403)", () => {
  const names = [
    { name: "Kyiv", count: 3 },
    { name: "Київ", count: 1 },
  ];

  it("picks the script of the interface language", () => {
    expect(cityGroupLabel(names, "uk")).toBe("Київ");
    expect(cityGroupLabel(names, "en")).toBe("Kyiv");
  });

  it("falls back to the most common name", () => {
    expect(cityGroupLabel([{ name: "Lviv", count: 1 }, { name: "Lwów", count: 2 }], "uk")).toBe("Lwów");
    expect(cityGroupLabel([], "en")).toBe("");
  });
});

describe("suspiciousCityPairs (#403)", () => {
  it("lists same-named places up to 10 km apart, ignoring case and spaces", () => {
    const pairs = suspiciousCityPairs(
      groupCities([
        record({ placeId: "1", names: ["Ivanivka"] }),
        record({ placeId: "2", names: [" ivanivka "], lat: north(5) }),
        record({ placeId: "3", names: ["Ivanivka"], lat: north(30) }),
        record({ placeId: "4", names: ["Other"], lat: north(3) }),
      ]),
    );
    expect(pairs.map(([a, b]) => [a.ids[0], b.ids[0]])).toEqual([["1", "2"]]);
  });
});
