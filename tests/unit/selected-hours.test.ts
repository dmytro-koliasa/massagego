import { describe, expect, it } from "vitest";
import {
  availabilityRangesFor,
  sortHourStarts,
  splitByFreeHours,
} from "@/lib/selected-hours";

const H = (iso: string) => new Date(iso).toISOString();

describe("selected hours", () => {
  it("sorts hours by time and drops duplicates and garbage", () => {
    expect(
      sortHourStarts([
        "2027-01-05T10:00:00.000Z",
        "2027-01-04T09:00:00.000Z",
        "2027-01-05T10:00:00.000Z",
        "nope",
      ]),
    ).toEqual(["2027-01-04T09:00:00.000Z", "2027-01-05T10:00:00.000Z"]);
  });

  it("covers hours in neighbouring weeks with one range", () => {
    const ranges = availabilityRangesFor([
      "2027-01-04T09:00:00.000Z",
      "2027-01-12T09:00:00.000Z",
    ]);
    expect(ranges).toEqual([
      { from: H("2027-01-04T09:00:00.000Z"), to: H("2027-01-12T10:00:00.000Z") },
    ]);
  });

  it("splits hours that are months apart into separate ranges", () => {
    const ranges = availabilityRangesFor([
      "2027-01-04T09:00:00.000Z",
      "2027-03-20T09:00:00.000Z",
    ]);
    expect(ranges).toHaveLength(2);
  });

  it("returns no ranges for an empty choice", () => {
    expect(availabilityRangesFor([])).toEqual([]);
  });

  it("separates hours that are no longer free and keeps the rest", () => {
    const result = splitByFreeHours(
      ["2027-01-05T10:00:00.000Z", "2027-01-04T09:00:00.000Z"],
      ["2027-01-05T10:00:00.000Z"],
    );
    expect(result.kept).toEqual(["2027-01-05T10:00:00.000Z"]);
    expect(result.lost).toEqual(["2027-01-04T09:00:00.000Z"]);
  });
});
