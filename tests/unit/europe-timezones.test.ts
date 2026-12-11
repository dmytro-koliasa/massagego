import { describe, expect, it } from "vitest";
import { filterEuropeTimeZones } from "@/lib/europe-timezones";

describe("filterEuropeTimeZones", () => {
  it("matches IANA ids and European city aliases", () => {
    expect(filterEuropeTimeZones("Europe/Helsinki").map((z) => z.id)).toContain(
      "Europe/Helsinki",
    );
    expect(filterEuropeTimeZones("Copenhagen").map((z) => z.id)).toContain(
      "Europe/Copenhagen",
    );
    expect(filterEuropeTimeZones("Данія", "uk").map((z) => z.id)).toContain(
      "Europe/Copenhagen",
    );
  });

  it("returns nothing for empty or unrelated queries", () => {
    expect(filterEuropeTimeZones("")).toEqual([]);
    expect(filterEuropeTimeZones("Tokyo")).toEqual([]);
  });
});
