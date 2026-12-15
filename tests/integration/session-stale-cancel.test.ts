import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";
const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
const actor = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/masseur-session.server", () => ({ requireMasseurSession: async () => ({ ok: true, userId: actor.id, timeZone: "Europe/Kyiv" }) }));
describe.skipIf(!url)("stale session cancellation", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let POST: typeof import("@/app/api/masseur/bookings/resolve/route").POST;
  let clientId = "", oldId = "", currentId = "";
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ POST } = await import("@/app/api/masseur/bookings/resolve/route"));
    const suffix = `${Date.now()}`;
    actor.id = (await prisma.user.create({ data: completeMasseurData({ email: `stale-m-${suffix}@test.local` }) })).id;
    clientId = (await prisma.user.create({ data: completeClientData({ email: `stale-c-${suffix}@test.local` }) })).id;
    const slotStart = new Date("2030-01-01T10:00:00Z");
    oldId = (await prisma.booking.create({ data: { masseurId: actor.id, clientUserId: clientId, clientName: "Test", clientPhone: "", slotStart, status: "cancelled" } })).id;
    currentId = (await prisma.booking.create({ data: { masseurId: actor.id, clientUserId: clientId, clientName: "Test", clientPhone: "", slotStart } })).id;
  });
  afterAll(async () => { await prisma.booking.deleteMany({ where: { masseurId: actor.id } }); await prisma.user.deleteMany({ where: { id: { in: [actor.id, clientId] } } }); await prisma.$disconnect(); });
  it("cannot cancel the replacement booking using the old booking id", async () => {
    const response = await POST(new Request("http://test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId: oldId, slotStart: "2030-01-01T10:00:00.000Z", availability: "unavailable" }) }));
    expect(response.status).toBe(404);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: currentId } })).status).toBe("confirmed");
  });
});
