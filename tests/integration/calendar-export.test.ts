/**
 * #385 — .ics export of a confirmed future session.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData, slotInsideBookingWindow } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) process.env.DATABASE_URL = TEST_DATABASE_URL;

const gate = vi.hoisted(() => ({
  userId: "",
  portal: "client" as "client" | "masseur",
  asked: [] as (string | null | undefined)[],
}));
vi.mock("@/lib/portal-session.server", () => ({
  requirePortalUser: async (options?: { portal?: string | null }) => {
    gate.asked.push(options?.portal);
    return { ok: true, userId: gate.userId, portal: gate.portal };
  },
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;
const HOUR = 3_600_000;

describeDb("calendar export (database)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let GET: typeof import("@/app/api/bookings/[id]/calendar.ics/route").GET;
  const tag = `${Date.now()}`;
  const digits = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  let masseurId = "";
  let clientId = "";
  let otherId = "";
  const base = slotInsideBookingWindow(10, 8);
  const at = (hours: number) => new Date(base.getTime() + hours * HOUR);

  async function book(hours: number[], extra: Record<string, unknown> = {}) {
    const group = randomUUID();
    const rows = [];
    for (const h of hours) {
      rows.push(
        await prisma.booking.create({
          data: {
            masseurId,
            clientUserId: clientId,
            bookingGroupId: group,
            bookingGroupSize: hours.length,
            clientName: "Private Client",
            clientPhone: "+380509998877",
            clientAddress: "Secret street 7",
            note: "private note text",
            slotStart: at(h),
            massageType: "classic",
            servicePlace: "home_visit",
            status: "confirmed",
            ...extra,
          },
        }),
      );
    }
    return rows;
  }

  function get(id: string, query = "") {
    return GET(new Request(`http://test/api/bookings/${id}/calendar.ics${query}`), {
      params: Promise.resolve({ id }),
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ GET } = await import("@/app/api/bookings/[id]/calendar.ics/route"));
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `ics-m-${tag}@test.local`,
        phone: `+380671${digits()}`,
        slug: `ics-m-${tag}`,
        name: "Ics Masseur",
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({ email: `ics-c-${tag}@test.local`, phone: `+380672${digits()}`, name: "Ics Client" }),
    });
    const other = await prisma.user.create({
      data: completeClientData({ email: `ics-o-${tag}@test.local`, phone: `+380673${digits()}` }),
    });
    masseurId = masseur.id;
    clientId = client.id;
    otherId = other.id;
  });

  beforeEach(async () => {
    gate.userId = clientId;
    gate.portal = "client";
    gate.asked = [];
    await prisma.booking.deleteMany({ where: { masseurId } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.booking.deleteMany({ where: { masseurId } });
    await prisma.user.deleteMany({ where: { id: { in: [masseurId, clientId, otherId].filter(Boolean) } } });
    await prisma.$disconnect();
  });

  it("gives the client a calendar file without any private data", async () => {
    const [first] = await book([0, 1]);
    const response = await get(first!.id, "?portal=client");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/calendar");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("cache-control")).toContain("no-store");
    const text = await response.text();
    expect(text).toContain("SUMMARY:Massage: Ics Masseur");
    expect(text).toContain("DTSTART;TZID=Europe/Kyiv:");
    // Two adjacent hours are one event of two hours.
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    for (const secret of ["Secret street", "private note", "380509998877", "Private Client"]) {
      expect(text).not.toContain(secret);
    }
    expect(gate.asked).toEqual(["client"]);
  });

  it("gives the masseur the client's name", async () => {
    const [first] = await book([0]);
    gate.userId = masseurId;
    gate.portal = "masseur";
    const text = await (await get(first!.id)).text();
    expect(text).toContain("SUMMARY:Massage: Ics Client");
    expect(text).not.toContain("Secret street");
  });

  it("gives hours that are not adjacent separate events with stable ids", async () => {
    const [first] = await book([0, 1, 5]);
    const one = await (await get(first!.id)).text();
    const two = await (await get(first!.id)).text();
    expect(one.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    const uids = (text: string) => [...text.matchAll(/UID:(.+)\r\n/g)].map((match) => match[1]);
    expect(uids(one)).toEqual(uids(two));
    expect(new Set(uids(one)).size).toBe(2);
  });

  it("answers the same 404 for another client's and a missing session", async () => {
    const [mine] = await book([0]);
    gate.userId = otherId;
    const foreign = await get(mine!.id);
    const missing = await get("doesnotexist");
    expect(foreign.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await foreign.json()).toEqual(await missing.json());
  });

  it("refuses a cancelled and a past session", async () => {
    const [cancelled] = await book([0], { status: "cancelled", cancelledBy: "client", cancelledAt: new Date() });
    expect((await get(cancelled!.id)).status).toBe(409);
    const past = await prisma.booking.create({
      data: {
        masseurId, clientUserId: clientId, clientName: "Private Client", clientPhone: "+380509998877",
        slotStart: new Date(Date.now() - 3 * HOUR), massageType: "classic", servicePlace: "private_office", status: "confirmed",
      },
    });
    expect((await get(past.id)).status).toBe(409);
  });
});
