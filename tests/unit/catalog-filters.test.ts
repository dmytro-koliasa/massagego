import { describe, expect, it } from "vitest";
import {
  catalogConditions,
  EMPTY_CATALOG_FILTERS,
  parseCatalogFilters,
  removeCatalogCondition,
} from "@/lib/catalog-filters";
import { buildClientCatalogHref, parseCatalogSearchParams } from "@/lib/catalog-url";

const NOW = new Date("2026-12-20T18:00:00Z");
const parse = (params: Record<string, string>) => parseCatalogFilters(params, NOW);

describe("parseCatalogFilters (#391)", () => {
  it("returns no conditions for an empty or unknown query", () => {
    expect(parse({})).toEqual(EMPTY_CATALOG_FILTERS);
    expect(parse({ foo: "bar", types: "nope", places: "moon", langs: "xx" })).toEqual(EMPTY_CATALOG_FILTERS);
  });

  it("keeps known ids only, once each, in a fixed order", () => {
    const filters = parse({
      types: "thai,classic,custom:x,thai",
      places: "home_visit,clinic",
      langs: "pl,uk,zz",
    });
    expect(filters.types).toEqual(["classic", "thai"]);
    expect(filters.places).toEqual(["clinic", "home_visit"]);
    expect(filters.langs).toEqual(["uk", "pl"]);
  });

  it("accepts a date with a range and rejects bad dates", () => {
    expect(parse({ date: "2026-12-25", from: "17:00", to: "21:00" })).toMatchObject({
      date: "2026-12-25", from: "17:00", to: "21:00",
    });
    for (const date of ["2026-12-18", "2027-06-01", "2026-13-01", "tomorrow", "2026-12-2"]) {
      expect(parse({ date, from: "17:00" })).toMatchObject({ date: null, from: null, to: null });
    }
  });

  it("ignores a time range without a date and a range that ends before it starts", () => {
    expect(parse({ from: "17:00", to: "21:00" })).toMatchObject({ from: null, to: null });
    expect(parse({ date: "2026-12-25", from: "21:00", to: "17:00" })).toMatchObject({ from: "21:00", to: null });
    expect(parse({ date: "2026-12-25", from: "25:00", to: "9:00" })).toMatchObject({ from: null, to: null });
  });

  it("trims the name, needs two characters and caps the length", () => {
    expect(parse({ q: "  Anna   Maria " }).q).toBe("Anna Maria");
    expect(parse({ q: "a" }).q).toBe("");
    expect(parse({ q: "x".repeat(200) }).q).toHaveLength(60);
  });

  it("reads the flags only from 1", () => {
    expect(parse({ kids: "1", soon: "1" })).toMatchObject({ kids: true, soon: true });
    expect(parse({ kids: "true", soon: "0" })).toMatchObject({ kids: false, soon: false });
    expect(parse({ fav: "1" }).fav).toBe(true);
    expect(parse({ fav: "yes" }).fav).toBe(false);
  });
});

describe("catalog state in the URL (#391)", () => {
  it("round-trips every condition through the href", () => {
    const filters = parse({
      date: "2026-12-25", from: "17:00", to: "21:00", types: "thai,classic",
      places: "clinic", langs: "uk,en", kids: "1", q: "Anna", soon: "1",
    });
    const href = buildClientCatalogHref({ city: "id:42", page: 3, filters, view: "table" });
    const query = Object.fromEntries(new URL(href, "https://x.test").searchParams);
    const back = parseCatalogSearchParams(query, NOW);
    expect(back).toEqual({ city: "id:42", page: "3", view: "table", filters });
    expect(buildClientCatalogHref({ city: back.city!, page: 3, filters: back.filters, view: back.view })).toBe(href);
  });

  it("leaves nothing in the URL when no filter is set", () => {
    expect(buildClientCatalogHref({ city: "", page: 1, filters: EMPTY_CATALOG_FILTERS })).toBe("/client/dashboard");
  });
});

describe("conditions (#391)", () => {
  it("removes one condition at a time", () => {
    let filters = parse({ date: "2026-12-25", from: "17:00", types: "thai,classic", kids: "1", q: "An" });
    expect(catalogConditions(filters).map((c) => c.key)).toEqual(["date", "types", "types", "kids", "q"]);
    filters = removeCatalogCondition(filters, { key: "types", value: "thai" });
    expect(filters.types).toEqual(["classic"]);
    filters = removeCatalogCondition(filters, { key: "date" });
    expect(filters).toMatchObject({ date: null, from: null, to: null });
    filters = removeCatalogCondition(removeCatalogCondition(filters, { key: "kids" }), { key: "q" });
    expect(filters).toMatchObject({ kids: false, q: "" });
  });
});
