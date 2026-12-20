import { describe, expect, it } from "vitest";
import { catalogAvailabilityWindow, catalogMinHours } from "@/lib/catalog-availability";

const NOW = new Date("2026-12-20T18:00:00Z");
const base = { date: null, from: null, to: null, soon: false };

describe("catalogAvailabilityWindow (#391)", () => {
  it("has no window without a date or the 7-day flag", () => {
    expect(catalogAvailabilityWindow(base, "Europe/Kyiv", NOW)).toBeNull();
  });

  it("reads the date and range in the masseur's own zone", () => {
    const window = catalogAvailabilityWindow(
      { ...base, date: "2026-12-25", from: "17:00", to: "21:00" },
      "Europe/Kyiv",
      NOW,
    );
    // Kyiv is UTC+2 in December.
    expect(window).toEqual({
      from: new Date("2026-12-25T15:00:00Z"),
      to: new Date("2026-12-25T19:00:00Z"),
    });
    expect(
      catalogAvailabilityWindow({ ...base, date: "2026-12-25", from: "17:00", to: "21:00" }, "America/New_York", NOW),
    ).toEqual({ from: new Date("2026-12-25T22:00:00Z"), to: new Date("2026-12-26T02:00:00Z") });
  });

  it("covers the whole local day without a range, across a clock change", () => {
    const day = catalogAvailabilityWindow({ ...base, date: "2027-03-28" }, "Europe/Kyiv", NOW);
    // 28 Mar 2027: clocks go forward, so the day is 23 hours long.
    expect((day!.to.getTime() - day!.from.getTime()) / 3_600_000).toBe(23);
  });

  it("runs from now for seven days, whatever the weekday", () => {
    expect(catalogAvailabilityWindow({ ...base, soon: true }, "Europe/Kyiv", NOW)).toEqual({
      from: NOW,
      to: new Date("2026-12-27T18:00:00Z"),
    });
  });

  it("uses the overlap of a date and the 7 days", () => {
    expect(
      catalogAvailabilityWindow({ ...base, soon: true, date: "2026-12-22", from: "10:00" }, "Europe/Kyiv", NOW),
    ).toEqual({ from: new Date("2026-12-22T08:00:00Z"), to: new Date("2026-12-22T22:00:00Z") });
    const later = catalogAvailabilityWindow({ ...base, soon: true, date: "2027-01-10" }, "Europe/Kyiv", NOW)!;
    expect(later.to <= later.from).toBe(true);
  });
});

describe("catalogMinHours (#391)", () => {
  it("needs one hour when a non-home place the filter allows is offered", () => {
    expect(catalogMinHours(["clinic", "home_visit"], [], 3)).toBe(1);
    expect(catalogMinHours(["clinic", "home_visit"], ["clinic", "home_visit"], 3)).toBe(1);
  });

  it("needs the home-visit block otherwise", () => {
    expect(catalogMinHours(["home_visit"], [], 3)).toBe(3);
    expect(catalogMinHours(["clinic", "home_visit"], ["home_visit"], 2)).toBe(2);
    expect(catalogMinHours(["clinic"], ["home_visit"], null)).toBe(2);
  });
});
