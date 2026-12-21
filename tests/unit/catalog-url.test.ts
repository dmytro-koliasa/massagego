import { describe, expect, it } from "vitest";
import {
  buildCatalogBackHref,
  buildCatalogProfileHref,
  buildClientCatalogHref,
  parseCatalogSearchParams,
} from "@/lib/catalog-url";
import { EMPTY_CATALOG_FILTERS } from "@/lib/catalog-filters";

describe("catalog URL helpers (#207 AD-3)", () => {
  it("builds shareable hrefs", () => {
    expect(buildClientCatalogHref({ city: "all", page: 2 })).toBe(
      "/client/dashboard?city=all&page=2",
    );
    expect(
      buildClientCatalogHref({ city: "id:ChIJ123", page: 1 }),
    ).toBe("/client/dashboard?city=id%3AChIJ123");
    expect(buildClientCatalogHref({ city: "", page: 1 })).toBe(
      "/client/dashboard",
    );
  });

  it("parses search params from App Router shape", () => {
    expect(
      parseCatalogSearchParams({ city: "all", page: ["2"] }),
    ).toEqual({
      city: "all",
      page: "2",
      view: "grid",
      filters: EMPTY_CATALOG_FILTERS,
    });
    expect(parseCatalogSearchParams({})).toMatchObject({ city: null, page: null });
  });
});

describe("profile link and back link (#391)", () => {
  const now = new Date("2026-06-10T10:00:00Z");

  it("puts the catalog state on the profile link", () => {
    const href = buildCatalogProfileHref("anna", {
      city: "all",
      page: 3,
      view: "table",
      filters: { ...EMPTY_CATALOG_FILTERS, kids: true },
    });
    expect(href).toBe("/client/masseur/anna?city=all&kids=1&view=table&page=3");
  });

  it("rebuilds the catalog through the validator and names the card", () => {
    const href = buildCatalogBackHref(
      { city: "all", page: "3", kids: "1", view: "table", evil: "x", types: "nope" },
      "card_1",
      now,
    );
    const url = new URL(href, "http://local");
    expect(url.pathname).toBe("/client/dashboard");
    expect(url.searchParams.get("city")).toBe("all");
    expect(url.searchParams.get("page")).toBe("3");
    expect(url.searchParams.get("kids")).toBe("1");
    expect(url.searchParams.get("view")).toBe("table");
    expect(url.searchParams.get("focus")).toBe("client-masseurs");
    expect(url.searchParams.get("card")).toBe("card_1");
    expect(url.searchParams.has("evil")).toBe(false);
    expect(url.searchParams.has("types")).toBe(false);
  });

  it("falls back to page one and drops an unsafe card id", () => {
    const href = buildCatalogBackHref({ page: "-4" }, 'a"><b', now);
    const url = new URL(href, "http://local");
    expect(url.searchParams.has("page")).toBe(false);
    expect(url.searchParams.has("card")).toBe(false);
  });
});
