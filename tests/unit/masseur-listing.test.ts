import { describe, expect, it } from "vitest";
import {
  isPublicProfileVisible,
  masseurListingGaps,
} from "@/lib/masseur-listing";

const listed = {
  name: "Olena Kovalenko",
  cityPlaceId: "place-1",
  servicePlaces: ["private_office"],
  massageTypes: '["classic"]',
  professionLabels: ["masseur"],
  addresses: ["1 Test Street"],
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
        name: " ",
        cityPlaceId: null,
        servicePlaces: [],
        professionLabels: [],
        addresses: [],
        phone: null,
        emailVerified: null,
        hasAvailability: false,
      }),
    ).toEqual([
      "name",
      "city",
      "profession",
      "service_place",
      "phone",
      "email",
      "availability",
    ]);
  });

  it("requires an address unless the only place is a home visit (#282)", () => {
    expect(
      masseurListingGaps({
        ...listed,
        servicePlaces: ["private_office"],
        addresses: [],
      }),
    ).toEqual(["address"]);
    expect(
      masseurListingGaps({
        ...listed,
        servicePlaces: ["home_visit"],
        addresses: [],
        homeVisitTravelNoteEn: "Call about travel",
        homeVisitTravelNoteUk: "Зателефонуйте щодо дороги",
      }),
    ).toEqual([]);
    expect(
      masseurListingGaps({
        ...listed,
        servicePlaces: ["home_visit", "clinic"],
        addresses: ["2 Clinic Lane"],
        homeVisitTravelNoteEn: "Call about travel",
        homeVisitTravelNoteUk: "Зателефонуйте щодо дороги",
      }),
    ).toEqual([]);
  });

  it.each([
    '["private_office"]',
    '["clinic"]',
    '["sports_center"]',
    '["home_visit"]',
    '["clinic","home_visit"]',
  ])("requires a selectable massage type for %s (#368)", (servicePlaces) => {
    const profile = {
      ...listed,
      servicePlaces,
      homeVisitTravelNoteEn: "Call first",
      homeVisitTravelNoteUk: "Зателефонуйте",
      publicProfileEnabled: true,
    };
    for (const massageTypes of ["[]", '["unknown"]', '["custom:"]', "bad json"]) {
      const incomplete = { ...profile, massageTypes };
      expect(masseurListingGaps(incomplete)).toEqual(["massage_type"]);
      expect(isPublicProfileVisible(incomplete)).toBe(false);
    }
    for (const massageTypes of ['["classic"]', '["custom:Sport"]']) {
      const ready = { ...profile, massageTypes };
      expect(isPublicProfileVisible(ready)).toBe(true);
    }
  });

  it("requires both travel notes when home visit is offered (#298)", () => {
    expect(
      masseurListingGaps({
        ...listed,
        servicePlaces: ["home_visit"],
        addresses: [],
      }),
    ).toEqual(["home_visit_travel_note"]);
    expect(
      masseurListingGaps({
        ...listed,
        servicePlaces: ["home_visit"],
        addresses: [],
        homeVisitTravelNoteEn: "Call me",
        homeVisitTravelNoteUk: " ",
      }),
    ).toEqual(["home_visit_travel_note"]);
    expect(
      masseurListingGaps({
        ...listed,
        servicePlaces: ["private_office"],
        homeVisitTravelNoteEn: null,
        homeVisitTravelNoteUk: null,
      }),
    ).toEqual([]);
  });

  it("accepts a name in any script and an availability count", () => {
    expect(
      masseurListingGaps({
        ...listed,
        name: "Олена",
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
