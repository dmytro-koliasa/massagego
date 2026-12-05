import { describe, expect, it } from "vitest";
import {
  isPublicProfileVisible,
  masseurListingGaps,
} from "@/lib/masseur-listing";

const listed = {
  nameEn: "Olena Kovalenko",
  nameUk: null,
  cityPlaceId: "place-1",
  address: "1 Test Street",
  phone: "+380501234567",
  emailVerified: new Date("2030-01-01T00:00:00.000Z"),
  blockedAt: null,
  deletedAt: null,
  hasAvailability: true,
  slug: "olena-kovalenko",
};

describe("masseurListingGaps (#235)", () => {
  it("is empty for a complete profile", () => {
    expect(masseurListingGaps(listed)).toEqual([]);
  });

  it("names each missing item", () => {
    expect(
      masseurListingGaps({
        ...listed,
        nameEn: " ",
        nameUk: "",
        cityPlaceId: null,
        address: "",
        phone: null,
        emailVerified: null,
        hasAvailability: false,
      }),
    ).toEqual(["name", "city", "address", "phone", "email", "availability"]);
  });

  it("accepts a name in either language and an availability count", () => {
    expect(
      masseurListingGaps({
        ...listed,
        nameEn: null,
        nameUk: "Олена",
        hasAvailability: undefined,
        _count: { availabilitySlots: 2 },
      }),
    ).toEqual([]);
  });
});

describe("isPublicProfileVisible (#235)", () => {
  it("needs the switch on and a listed profile", () => {
    expect(isPublicProfileVisible({ ...listed, publicProfileEnabled: true })).toBe(true);
    expect(isPublicProfileVisible({ ...listed, publicProfileEnabled: false })).toBe(false);
    expect(
      isPublicProfileVisible({ ...listed, publicProfileEnabled: true, hasAvailability: false }),
    ).toBe(false);
    expect(
      isPublicProfileVisible({ ...listed, publicProfileEnabled: false, hasAvailability: false }),
    ).toBe(false);
  });

  it("is off by default and when the switch is missing", () => {
    expect(isPublicProfileVisible(listed)).toBe(false);
    expect(isPublicProfileVisible({ ...listed, publicProfileEnabled: null })).toBe(false);
  });

  it("needs a slug", () => {
    expect(
      isPublicProfileVisible({ ...listed, publicProfileEnabled: true, slug: null }),
    ).toBe(false);
    expect(
      isPublicProfileVisible({ ...listed, publicProfileEnabled: true, slug: " " }),
    ).toBe(false);
  });

  it("is hidden for a blocked or deleted masseur", () => {
    const on = { ...listed, publicProfileEnabled: true };
    expect(isPublicProfileVisible({ ...on, blockedAt: new Date() })).toBe(false);
    expect(isPublicProfileVisible({ ...on, deletedAt: new Date() })).toBe(false);
  });
});
