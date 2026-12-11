/**
 * #282 — place types are a fixed list, and an address is required
 * unless the only place is a home visit.
 */
import { describe, expect, it } from "vitest";
import {
  HOME_VISIT_ONLY_JSON,
  MAX_ADDRESSES,
  cleanAddresses,
  parseServicePlaces,
  placesRequireAddress,
  serializeServicePlaces,
} from "@/lib/service-places";
import { masseurProfileSchema, parseWithSchema } from "@/lib/validation";

const profile = {
  city: {
    placeId: "place-1",
    countryCode: "UA",
    nameEn: "Kyiv",
    nameUk: "Київ",
  },
  phone: "+380501112233",
  timezone: "Europe/Kyiv",
  servicePlaces: ["private_office"],
  addresses: ["1 Test Street"],
};

describe("service places (#282)", () => {
  it("keeps ids in the constant order and drops unknowns", () => {
    expect(
      serializeServicePlaces(["clinic", "home_visit", "clinic", "nope"]),
    ).toBe('["clinic","home_visit"]');
    expect(parseServicePlaces('["sports_center","home_visit"]')).toEqual([
      "sports_center",
      "home_visit",
    ]);
    expect(parseServicePlaces("[]")).toEqual([]);
    expect(parseServicePlaces("not-json")).toEqual([]);
    expect(serializeServicePlaces(["home_visit"])).toBe(HOME_VISIT_ONLY_JSON);
  });

  it("requires an address for every place except a lone home visit", () => {
    expect(placesRequireAddress([])).toBe(false);
    expect(placesRequireAddress(["home_visit"])).toBe(false);
    expect(placesRequireAddress(["private_office"])).toBe(true);
    expect(placesRequireAddress(["home_visit", "clinic"])).toBe(true);
  });

  it("drops blank address lines and stops at the maximum", () => {
    expect(cleanAddresses(["  ", " 1 A ", ""])).toEqual(["1 A"]);
    const many = Array.from({ length: MAX_ADDRESSES + 2 }, (_, index) => `${index}`);
    expect(cleanAddresses(many)).toHaveLength(MAX_ADDRESSES);
  });

  it("accepts the lists on the profile schema and rejects a bad place or too many streets", () => {
    expect(parseWithSchema(masseurProfileSchema, profile).ok).toBe(true);
    expect(
      parseWithSchema(masseurProfileSchema, {
        ...profile,
        servicePlaces: ["shed"],
      }),
    ).toEqual({ ok: false, error: "invalid_service_place" });
    expect(
      parseWithSchema(masseurProfileSchema, {
        ...profile,
        addresses: Array.from({ length: MAX_ADDRESSES + 1 }, () => "1 Street"),
      }),
    ).toEqual({ ok: false, error: "too_many_addresses" });
  });
});
