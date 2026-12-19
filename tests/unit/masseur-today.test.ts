import { describe, expect, it } from "vitest";
import {
  buildMasseurToday,
  groupSessions,
  todayBounds,
  type TodayBookingRow,
} from "@/lib/masseur-today";

const HOUR = 3_600_000;
const now = new Date("2026-12-19T10:00:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * HOUR);

let next = 0;
function row(hours: number, data: Partial<TodayBookingRow> = {}): TodayBookingRow {
  next += 1;
  return {
    id: `b${next}`,
    slotStart: at(hours),
    bookingGroupId: null,
    clientUserId: "client",
    clientName: "Ann",
    clientPhone: "+380501112233",
    massageType: "classic",
    servicePlace: "private_office",
    createdAt: at(-100),
    cancelledAt: null,
    client: { deletedAt: null },
    ...data,
  };
}

const build = (input: Partial<Parameters<typeof buildMasseurToday>[0]> = {}) =>
  buildMasseurToday({
    now,
    timeZone: "Europe/Kyiv",
    slotStarts: [],
    today: [],
    upcoming: [],
    changed: [],
    ...input,
  });

describe("todayBounds", () => {
  it("uses the masseur's calendar day", () => {
    // 22:30 UTC is already the next day in Kyiv.
    const { from, to } = todayBounds(new Date("2026-12-19T22:30:00Z"), "Europe/Kyiv");
    expect(from.toISOString()).toBe("2026-12-19T22:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-20T22:00:00.000Z");
  });

  it("keeps a 25-hour day when the clock goes back", () => {
    const { from, to } = todayBounds(new Date("2026-10-25T12:00:00Z"), "Europe/Kyiv");
    expect((to.getTime() - from.getTime()) / HOUR).toBe(25);
  });
});

describe("groupSessions", () => {
  it("merges consecutive hours of one client request", () => {
    const sessions = groupSessions(
      [row(2, { bookingGroupId: "g" }), row(1, { bookingGroupId: "g" })],
      now,
    );
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      start: at(1).toISOString(),
      end: at(3).toISOString(),
      manual: false,
      past: false,
    });
  });

  it("keeps separate requests apart and merges one manual entry", () => {
    expect(groupSessions([row(1), row(2)], now)).toHaveLength(2);
    const manual = { clientUserId: null, client: null };
    const sessions = groupSessions([row(1, manual), row(2, manual)], now);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].manual).toBe(true);
  });

  it("marks a session past only after it ends and hides a deleted client's name", () => {
    const [ended, running] = groupSessions(
      [row(-1), row(-0.5, { client: { deletedAt: now } })],
      now,
    );
    expect(ended.past).toBe(true);
    expect(running).toMatchObject({ past: false, clientName: "deleted_user" });
  });
});

describe("buildMasseurToday", () => {
  it("merges free hours and drops booked and started ones", () => {
    const result = build({
      slotStarts: [at(-1), at(0), at(1), at(2), at(3), at(5)],
      today: [row(3)],
    });
    expect(result.entries.map((entry) => [entry.kind, entry.start, entry.end])).toEqual([
      ["free", at(1).toISOString(), at(3).toISOString()],
      ["session", at(3).toISOString(), at(4).toISOString()],
      ["free", at(5).toISOString(), at(6).toISOString()],
    ]);
  });

  it("tells a day without published hours from a day without bookings", () => {
    expect(build().hasPublishedHours).toBe(false);
    expect(build({ slotStarts: [at(-2)] }).hasPublishedHours).toBe(true);
    expect(build({ today: [row(1)] }).hasPublishedHours).toBe(true);
  });

  it("takes the next visit from any day", () => {
    expect(build({ upcoming: [row(48)] }).next?.start).toBe(at(48).toISOString());
  });

  it("lists changes of the last 24 hours once per request, newest first", () => {
    const { changes } = build({
      changed: [
        row(30, { bookingGroupId: "g", createdAt: at(-2) }),
        row(31, { bookingGroupId: "g", createdAt: at(-2) }),
        row(40, { createdAt: at(-30), cancelledAt: at(-1) }),
        row(50, { createdAt: at(-30) }),
      ],
    });
    expect(changes.map((change) => [change.kind, change.start])).toEqual([
      ["cancelled", at(40).toISOString()],
      ["booked", at(30).toISOString()],
    ]);
  });
});
