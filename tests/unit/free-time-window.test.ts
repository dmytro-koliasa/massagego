import { describe, expect, it } from "vitest";
import {
  decideNotice,
  matchingWindows,
  subscriptionExpiry,
} from "@/lib/free-time-window";

const ZONE = "Europe/Kyiv";
const H = 3_600_000;
// Kyiv is UTC+2 in January: 10:00 local = 08:00Z.
const at = (day: string, hour: number) => new Date(`${day}T${String(hour - 2).padStart(2, "0")}:00:00Z`);
const base = { dateFrom: "2027-01-10", dateTo: "2027-01-12", fromMinute: 9 * 60, toMinute: 18 * 60, minRun: 1 };

describe("matchingWindows (#386)", () => {
  it("joins adjacent hours into one window", () => {
    const result = matchingWindows([at("2027-01-10", 10), at("2027-01-10", 11), at("2027-01-10", 14)], ZONE, base);
    expect(result.map((w) => [w.start.toISOString(), w.hours])).toEqual([
      [at("2027-01-10", 10).toISOString(), 2],
      [at("2027-01-10", 14).toISOString(), 1],
    ]);
  });

  it("uses the masseur's time of day, not UTC", () => {
    // 08:00 local is before 09:00; 17:00 local fits, 18:00 does not.
    const result = matchingWindows([at("2027-01-10", 8), at("2027-01-10", 17), at("2027-01-10", 18)], ZONE, base);
    expect(result).toHaveLength(1);
    expect(result[0].start).toEqual(at("2027-01-10", 17));
  });

  it("ignores days outside the range", () => {
    expect(matchingWindows([at("2027-01-09", 10), at("2027-01-13", 10)], ZONE, base)).toEqual([]);
  });

  it("needs the home-visit run", () => {
    const home = { ...base, minRun: 2 };
    expect(matchingWindows([at("2027-01-10", 10)], ZONE, home)).toEqual([]);
    expect(matchingWindows([at("2027-01-10", 10), at("2027-01-10", 11)], ZONE, home)).toHaveLength(1);
  });
});

describe("decideNotice (#386)", () => {
  const now = new Date("2027-01-10T00:00:00Z");
  const windows = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ start: new Date(now.getTime() + n * 24 * H), hours: 1 }));

  it("names at most five windows", () => {
    const decision = decideNotice({ windows, reported: [], lastNotifiedAt: null, now });
    expect(decision.notify).toHaveLength(5);
  });

  it("does not repeat reported windows", () => {
    const first = decideNotice({ windows, reported: [], lastNotifiedAt: null, now });
    const later = new Date(now.getTime() + 7 * H);
    const second = decideNotice({ windows, reported: first.reported, lastNotifiedAt: now, now: later });
    expect(second.notify.map((w) => w.start.toISOString())).toEqual(
      windows.slice(5).map((w) => w.start.toISOString()),
    );
  });

  it("waits six hours between notices and keeps the windows for later", () => {
    const soon = new Date(now.getTime() + 5 * H);
    const decision = decideNotice({ windows, reported: [], lastNotifiedAt: now, now: soon });
    expect(decision.notify).toEqual([]);
    expect(decision.reported).toEqual([]);
  });

  it("drops reported windows that are in the past", () => {
    const decision = decideNotice({
      windows: [],
      reported: [new Date(now.getTime() - H).toISOString()],
      lastNotifiedAt: null,
      now,
    });
    expect(decision.reported).toEqual([]);
  });
});

describe("subscriptionExpiry (#386)", () => {
  const now = new Date("2027-01-10T10:00:00Z");
  it("ends with the last day", () => {
    expect(subscriptionExpiry("2027-01-12", ZONE, now).toISOString()).toBe("2027-01-12T21:59:59.999Z");
  });
  it("is capped at 30 days", () => {
    expect(subscriptionExpiry("2027-05-01", ZONE, now).toISOString()).toBe("2027-02-09T10:00:00.000Z");
  });
});
