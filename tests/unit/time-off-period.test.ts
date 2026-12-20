import { describe, expect, it } from "vitest";
import { isInTimeOff, timeOffBounds } from "@/lib/time-off-period";

const zone = "Europe/Kyiv";
const hours = (bounds: { start: Date; end: Date } | null) =>
  bounds ? (bounds.end.getTime() - bounds.start.getTime()) / 3_600_000 : null;

describe("timeOffBounds", () => {
  it("takes whole days inclusive, in the masseur's zone", () => {
    const bounds = timeOffBounds({ mode: "days", fromDate: "2026-12-21", toDate: "2026-12-22" }, zone);
    expect(bounds?.start.toISOString()).toBe("2026-12-20T22:00:00.000Z");
    expect(hours(bounds)).toBe(48);
  });

  it("keeps the real length of a day when the clock changes", () => {
    expect(hours(timeOffBounds({ mode: "days", fromDate: "2027-03-28", toDate: "2027-03-28" }, zone))).toBe(23);
    expect(hours(timeOffBounds({ mode: "days", fromDate: "2027-10-31", toDate: "2027-10-31" }, zone))).toBe(25);
  });

  it("takes hours within a day, up to midnight", () => {
    const bounds = timeOffBounds({ mode: "hours", fromDate: "2026-12-21", fromHour: 22, toHour: 24 }, zone);
    expect(hours(bounds)).toBe(2);
  });

  it.each([
    { mode: "days", fromDate: "2026-12-22", toDate: "2026-12-21" },
    { mode: "days", fromDate: "2026-01-01", toDate: "2027-01-02" },
    { mode: "days", fromDate: "2026-02-30", toDate: "2026-03-01" },
    { mode: "hours", fromDate: "2026-12-21", fromHour: 14, toHour: 14 },
  ] as const)("rejects %o", (input) => {
    expect(timeOffBounds(input, zone)).toBeNull();
  });
});

describe("isInTimeOff", () => {
  const periods = [{ start: "2026-12-21T10:00:00Z", end: "2026-12-21T12:00:00Z" }];

  it("covers the hours that overlap, not the neighbours", () => {
    expect(isInTimeOff("2026-12-21T09:00:00Z", periods)).toBe(false);
    expect(isInTimeOff("2026-12-21T10:00:00Z", periods)).toBe(true);
    expect(isInTimeOff("2026-12-21T11:00:00Z", periods)).toBe(true);
    expect(isInTimeOff("2026-12-21T12:00:00Z", periods)).toBe(false);
  });
});
