import { describe, expect, it } from "vitest";
import { dictionaries } from "@/lib/i18n";
import {
  availabilityLabelForNearest,
  cachedNearestFreeSlot,
  clearNearestFreeSlotCache,
  compareMasseurCatalogOrder,
  firstBookableConsecutiveRun,
  firstBookableSlot,
  formatNearestLabel,
  formatNoFreeTimeLabel,
  isCompleteMasseurProfile,
  isMasseurListed,
  NEAREST_FREE_SLOT_TTL_MS,
} from "@/lib/masseur-catalog";

const complete = {
  name: "Olena",
  cityPlaceId: "place-1",
  servicePlaces: ["private_office"],
  massageTypes: '["classic"]',
  professionLabels: ["masseur"],
  addresses: ["Khreshchatyk 1"],
  phone: "+380501112233",
  emailVerified: new Date("2030-01-01T00:00:00.000Z"),
};

describe("listed masseur predicate", () => {
  it("requires the single display name (#315)", () => {
    expect(isCompleteMasseurProfile(complete)).toBe(true);
    expect(isCompleteMasseurProfile({ ...complete, name: "Олена" })).toBe(true);
    expect(isCompleteMasseurProfile({ ...complete, name: "  " })).toBe(false);
    expect(isCompleteMasseurProfile({ ...complete, name: null })).toBe(false);
  });

  it("requires cityPlaceId (legacy city alone is not enough)", () => {
    expect(
      isCompleteMasseurProfile({ ...complete, cityPlaceId: "" }),
    ).toBe(false);
    expect(
      isCompleteMasseurProfile({ ...complete, cityPlaceId: "  " }),
    ).toBe(false);
  });

  it("requires a place type, an address unless it is only a home visit, and a phone", () => {
    expect(isCompleteMasseurProfile({ ...complete, addresses: [] })).toBe(false);
    expect(isCompleteMasseurProfile({ ...complete, massageTypes: "[]" })).toBe(false);
    expect(isCompleteMasseurProfile({ ...complete, servicePlaces: [] })).toBe(
      false,
    );
    expect(
      isCompleteMasseurProfile({
        ...complete,
        servicePlaces: ["home_visit"],
        addresses: [],
        homeVisitTravelNoteEn: "Call about travel",
        homeVisitTravelNoteUk: "Зателефонуйте щодо дороги",
      }),
    ).toBe(true);
    expect(
      isCompleteMasseurProfile({
        ...complete,
        servicePlaces: ["home_visit"],
        addresses: [],
      }),
    ).toBe(false);
    expect(isCompleteMasseurProfile({ ...complete, phone: "" })).toBe(false);
    expect(
      isCompleteMasseurProfile({ ...complete, professionLabels: [] }),
    ).toBe(false);
  });

  it("lists only when complete, email verified, and has availability history", () => {
    expect(isMasseurListed({ ...complete, hasAvailability: true })).toBe(true);
    expect(isMasseurListed({ ...complete, hasAvailability: false })).toBe(
      false,
    );
    expect(
      isMasseurListed({
        ...complete,
        _count: { availabilitySlots: 2 },
      }),
    ).toBe(true);
    expect(
      isMasseurListed({
        ...complete,
        _count: { availabilitySlots: 0 },
      }),
    ).toBe(false);
    expect(
      isMasseurListed({
        ...complete,
        emailVerified: null,
        hasAvailability: true,
      }),
    ).toBe(false);
  });

  it("does not list blocked or deleted masseurs (#133)", () => {
    expect(
      isMasseurListed({
        ...complete,
        hasAvailability: true,
        blockedAt: new Date("2030-01-01T00:00:00.000Z"),
      }),
    ).toBe(false);
    expect(
      isMasseurListed({
        ...complete,
        hasAvailability: true,
        deletedAt: new Date("2030-01-01T00:00:00.000Z"),
      }),
    ).toBe(false);
  });
});

describe("firstBookableConsecutiveRun (#298)", () => {
  const zone = "Europe/Kyiv";
  // Tuesday 10:00 Kyiv; lead 1h ⇒ earliest bookable after 11:00 Kyiv (= 09:00Z).
  const now = new Date("2027-01-12T08:00:00.000Z");
  const hour = (h: number) =>
    new Date(`2027-01-12T${String(h).padStart(2, "0")}:00:00.000Z`);

  it("returns the start of the first free N-hour run", () => {
    expect(
      firstBookableConsecutiveRun(
        [hour(10), hour(11), hour(12)],
        new Set(),
        zone,
        1,
        now,
        2,
      )?.toISOString(),
    ).toBe(hour(10).toISOString());
    expect(
      firstBookableConsecutiveRun(
        [hour(10), hour(12), hour(13)],
        new Set(),
        zone,
        1,
        now,
        2,
      )?.toISOString(),
    ).toBe(hour(12).toISOString());
  });

  it("skips booked hours inside a potential run", () => {
    expect(
      firstBookableConsecutiveRun(
        [hour(10), hour(11), hour(12)],
        new Set([hour(11).toISOString()]),
        zone,
        1,
        now,
        2,
      ),
    ).toBeNull();
  });
});

describe("nearest free time labels", () => {
  const zone = "Europe/Kyiv";
  // Winter: Kyiv = UTC+2. Local 10:00 = 08:00Z.
  const now = new Date("2027-01-12T08:00:00.000Z"); // Tuesday 10:00 Kyiv

  it("formats today and tomorrow in EN and UK", () => {
    const today = new Date("2027-01-12T09:00:00.000Z"); // 11:00 Kyiv
    expect(formatNearestLabel(today, zone, "en", now)).toBe(
      "Nearest: today, 11:00 (Kyiv, UTC+02:00)",
    );
    expect(formatNearestLabel(today, zone, "uk", now)).toBe(
      "Найближче: сьогодні, 11:00 (Kyiv, UTC+02:00)",
    );

    const tomorrow = new Date("2027-01-13T08:00:00.000Z"); // 10:00 Kyiv
    expect(formatNearestLabel(tomorrow, zone, "en", now)).toBe(
      "Nearest: tomorrow, 10:00 (Kyiv, UTC+02:00)",
    );
    expect(formatNearestLabel(tomorrow, zone, "uk", now)).toBe(
      "Найближче: завтра, 10:00 (Kyiv, UTC+02:00)",
    );
  });

  it("formats weekday+date beyond tomorrow", () => {
    const friday = new Date("2027-01-15T08:00:00.000Z"); // Fri 10:00 Kyiv
    const en = formatNearestLabel(friday, zone, "en", now);
    expect(en.startsWith("Nearest:")).toBe(true);
    expect(en).toContain("10:00");
    expect(en).toContain("(Kyiv, UTC+02:00)");
    expect(en.toLowerCase()).not.toContain("today");
    expect(en.toLowerCase()).not.toContain("tomorrow");
  });

  it("uses the dictionary words for the red plaque", () => {
    expect(formatNoFreeTimeLabel("en")).toBe(
      dictionaries.en.availabilityNoFreeTime,
    );
    expect(formatNoFreeTimeLabel("uk")).toBe(
      dictionaries.uk.availabilityNoFreeTime,
    );
    expect(availabilityLabelForNearest(null, zone, "en", now)).toBe(
      dictionaries.en.availabilityNoFreeTime,
    );
  });
});

describe("nearest slot choice (#281)", () => {
  const now = new Date("2027-01-12T08:00:00.000Z");
  const tooSoon = new Date("2027-01-12T09:00:00.000Z");
  const booked = new Date("2027-01-12T20:00:00.000Z");
  const free = new Date("2027-01-13T08:00:00.000Z");

  it("skips a slot inside the lead time and a booked slot", () => {
    const chosen = firstBookableSlot(
      [tooSoon, booked, free],
      new Set([booked.toISOString()]),
      "Europe/Kyiv",
      2,
      now,
    );
    expect(chosen?.toISOString()).toBe(free.toISOString());
  });

  it("returns null when nothing in the list can be booked", () => {
    expect(
      firstBookableSlot([tooSoon], new Set(), "Europe/Kyiv", 2, now),
    ).toBeNull();
  });

  it("reuses the nearest instant for a minute", async () => {
    clearNearestFreeSlotCache();
    let calls = 0;
    const load = async () => {
      calls += 1;
      return free;
    };
    const masseur = {
      id: "masseur-cache",
      timezone: "Europe/Kyiv",
      bookingLeadHours: 2,
    };
    const first = await cachedNearestFreeSlot(masseur, now, load);
    const again = await cachedNearestFreeSlot(
      masseur,
      new Date(now.getTime() + NEAREST_FREE_SLOT_TTL_MS - 1),
      load,
    );
    expect(again?.toISOString()).toBe(first?.toISOString());
    expect(calls).toBe(1);
    await cachedNearestFreeSlot(
      masseur,
      new Date(now.getTime() + NEAREST_FREE_SLOT_TTL_MS),
      load,
    );
    expect(calls).toBe(2);
  });
});

describe("catalog sort order", () => {
  it("puts free-time masseurs first, then newest within each group", () => {
    const rows = [
      { id: "old-free", hasFreeTime: true, createdAt: "2027-01-01T00:00:00Z" },
      { id: "new-busy", hasFreeTime: false, createdAt: "2027-01-10T00:00:00Z" },
      { id: "new-free", hasFreeTime: true, createdAt: "2027-01-09T00:00:00Z" },
      { id: "old-busy", hasFreeTime: false, createdAt: "2027-01-02T00:00:00Z" },
    ];
    const sorted = [...rows].sort(compareMasseurCatalogOrder);
    expect(sorted.map((row) => row.id)).toEqual([
      "new-free",
      "old-free",
      "new-busy",
      "old-busy",
    ]);
  });
});
