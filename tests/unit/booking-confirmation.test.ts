import { describe, expect, it } from "vitest";
import { groupHours, matchSessions, confirmationAddresses, confirmedResult } from "@/lib/booking-confirmation";

const first = "2026-12-16T12:00:00.000Z";
const second = "2026-12-16T13:00:00.000Z";
const input = {
  masseurId: "m", servicePlace: "private_office" as const, massageType: "classic",
  clientAddress: "", slotStarts: [first, second],
};
const rows = input.slotStarts.map(start => ({
  id: start, start, status: "confirmed", masseur: { id: "m", timezone: "Europe/Kyiv", cancelCutoffHours: 24 },
  servicePlace: "private_office", massageType: "classic", clientAddress: null,
}));

describe("booking confirmation", () => {
  it("does not confirm an incomplete or duplicated success response", () => {
    const response = {
      bookings: input.slotStarts.map(slotStart => ({ id: slotStart, slotStart })),
      timeZone: "Europe/Kyiv", cancelCutoffHours: 24,
    };
    const row = response.bookings[0];
    expect(confirmedResult(input, response)?.slotStarts).toEqual(input.slotStarts);
    expect(confirmedResult(input, { ...response, bookings: [row] })).toBeNull();
    expect(confirmedResult(input, { ...response, bookings: [row, row] })).toBeNull();
  });

  it("groups adjacent hours only on the same local date and uses the earliest cutoff", () => {
    const groups = groupHours([second, "2026-12-16T15:00:00Z", first], "Europe/Kyiv", 24);
    expect(groups).toHaveLength(2);
    expect(groups[0].start.toFormat("HH:mm")).toBe("14:00");
    expect(groups[0].end.toFormat("HH:mm")).toBe("16:00");
    expect(groups[0].deadline.toFormat("dd HH:mm")).toBe("15 14:00");
    expect(groupHours(["2026-12-16T21:00:00Z", "2026-12-16T22:00:00Z"], "Europe/Kyiv", 24)).toHaveLength(2);
  });

  it("requires every slot, matching provider, service, address and status", () => {
    expect(matchSessions(input, rows)?.sessions).toEqual(rows.map(row => ({ id: row.id, start: row.start })));
    expect(matchSessions(input, [rows[0], rows[0]])).toBeNull();
    for (const diff of [{ status: "cancelled" }, { masseur: { id: "other" } },
      { servicePlace: "clinic" }, { massageType: "thai" }, { clientAddress: "other" }]) {
      expect(matchSessions(input, [rows[0], { ...rows[1], ...diff }])).toBeNull();
    }
  });

  it("shows only the client's address on a home visit", () => {
    expect(confirmationAddresses(input, ["A", "B"])).toEqual(["A", "B"]);
    expect(confirmationAddresses({ ...input, servicePlace: "home_visit", clientAddress: "C" }, ["A"])).toEqual(["C"]);
  });
});
