import { describe, expect, it } from "vitest";
import {
  hasConsecutiveHourRun,
  hasHomeVisitTravelNotes,
  homeVisitCreateRequirementsOk,
  parseHomeVisitMinHours,
} from "@/lib/home-visit-rules";

describe("parseHomeVisitMinHours (#298)", () => {
  it("keeps 2 and 3", () => {
    expect(parseHomeVisitMinHours(2)).toBe(2);
    expect(parseHomeVisitMinHours(3)).toBe(3);
  });

  it("defaults anything else to 2", () => {
    expect(parseHomeVisitMinHours(1)).toBe(2);
    expect(parseHomeVisitMinHours(4)).toBe(2);
    expect(parseHomeVisitMinHours(null)).toBe(2);
    expect(parseHomeVisitMinHours(undefined)).toBe(2);
  });
});

describe("hasConsecutiveHourRun (#298)", () => {
  it("detects a run of N adjacent hours", () => {
    expect(
      hasConsecutiveHourRun(
        ["2031-07-15T10:00:00.000Z", "2031-07-15T11:00:00.000Z"],
        2,
      ),
    ).toBe(true);
    expect(
      hasConsecutiveHourRun(
        [
          "2031-07-15T10:00:00.000Z",
          "2031-07-15T11:00:00.000Z",
          "2031-07-15T12:00:00.000Z",
        ],
        3,
      ),
    ).toBe(true);
  });

  it("rejects short or gapped selections", () => {
    expect(
      hasConsecutiveHourRun(["2031-07-15T10:00:00.000Z"], 2),
    ).toBe(false);
    expect(
      hasConsecutiveHourRun(
        ["2031-07-15T10:00:00.000Z", "2031-07-15T12:00:00.000Z"],
        2,
      ),
    ).toBe(false);
    expect(
      hasConsecutiveHourRun(
        ["2031-07-15T10:00:00.000Z", "2031-07-15T11:00:00.000Z"],
        3,
      ),
    ).toBe(false);
  });

  it("finds a long enough run among extras", () => {
    expect(
      hasConsecutiveHourRun(
        [
          "2031-07-15T08:00:00.000Z",
          "2031-07-15T10:00:00.000Z",
          "2031-07-15T11:00:00.000Z",
          "2031-07-15T14:00:00.000Z",
        ],
        2,
      ),
    ).toBe(true);
  });
});

describe("homeVisitCreateRequirementsOk (#298)", () => {
  it("requires a massage type and N consecutive hours", () => {
    expect(
      homeVisitCreateRequirementsOk({
        massageType: "",
        slotStarts: [
          "2031-07-15T10:00:00.000Z",
          "2031-07-15T11:00:00.000Z",
        ],
        minHours: 2,
      }),
    ).toEqual({ ok: false, error: "massage_type_required" });

    expect(
      homeVisitCreateRequirementsOk({
        massageType: "classic",
        slotStarts: ["2031-07-15T10:00:00.000Z"],
        minHours: 2,
      }),
    ).toEqual({ ok: false, error: "HOME_VISIT_MIN_HOURS" });

    expect(
      homeVisitCreateRequirementsOk({
        massageType: "classic",
        slotStarts: [
          "2031-07-15T10:00:00.000Z",
          "2031-07-15T11:00:00.000Z",
        ],
        minHours: 2,
      }),
    ).toEqual({ ok: true });
  });
});

describe("hasHomeVisitTravelNotes (#298)", () => {
  it("needs both languages trimmed", () => {
    expect(hasHomeVisitTravelNotes("Call me", "Зателефонуйте")).toBe(true);
    expect(hasHomeVisitTravelNotes("Call me", "  ")).toBe(false);
    expect(hasHomeVisitTravelNotes(null, "Зателефонуйте")).toBe(false);
  });
});
