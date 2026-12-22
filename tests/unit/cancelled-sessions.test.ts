import { describe, expect, it } from "vitest";
import { toCancelledSession, type CancelledSessionRow } from "@/lib/cancelled-sessions";

const base: CancelledSessionRow = {
  id: "b1",
  slotStart: new Date("2026-12-30T10:00:00.000Z"),
  cancelledAt: new Date("2026-12-21T09:00:00.000Z"),
  cancelledBy: "client",
  cancelReason: "other",
  cancelReasonText: "Sick",
  client: { deletedAt: null },
  masseur: { name: "Olena", timezone: "Europe/Kyiv", deletedAt: null },
};

describe("toCancelledSession (#388)", () => {
  it("maps a client cancellation with the one-hour end and the masseur zone", () => {
    expect(toCancelledSession(base)).toEqual({
      id: "b1",
      start: "2026-12-30T10:00:00.000Z",
      end: "2026-12-30T11:00:00.000Z",
      timeZone: "Europe/Kyiv",
      masseurName: "Olena",
      masseurDeleted: false,
      cancelledAt: "2026-12-21T09:00:00.000Z",
      cancelledBy: "client",
      cancelReason: "other",
      cancelReasonText: "Sick",
    });
  });

  it("hides a client's reason text once that account is deleted", () => {
    const row = toCancelledSession({ ...base, client: { deletedAt: new Date() } });
    expect(row.cancelReasonText).toBeNull();
    expect(row.cancelReason).toBe("other");
  });

  it("hides a masseur's reason text and the name once the masseur is deleted", () => {
    const row = toCancelledSession({ ...base, cancelledBy: "masseur", masseur: { ...base.masseur, deletedAt: new Date() } });
    expect(row.cancelReasonText).toBeNull();
    expect(row.masseurName).toBeNull();
    expect(row.masseurDeleted).toBe(true);
  });

  it("keeps a client's text when only the masseur is deleted", () => {
    const row = toCancelledSession({ ...base, masseur: { ...base.masseur, deletedAt: new Date() } });
    expect(row.cancelReasonText).toBe("Sick");
  });
});
