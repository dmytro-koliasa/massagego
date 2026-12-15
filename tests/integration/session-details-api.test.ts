import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";
const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
const gate = vi.hoisted(() => ({ userId: "", portal: "client" as "client" | "masseur" }));
vi.mock("@/lib/portal-session.server", () => ({ requirePortalUser: async () => ({ ok: true, ...gate }) }));
describe.skipIf(!url)("session details API", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let GET: typeof import("@/app/api/bookings/[id]/route").GET;
  let clientId = "", otherId = "", masseurId = "", bookingId = "";
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma")); ({ GET } = await import("@/app/api/bookings/[id]/route"));
    const suffix = `${Date.now()}`;
    clientId = (await prisma.user.create({ data: completeClientData({ email: `api-client-${suffix}@test.local`, phone: "+380501112291" }) })).id;
    otherId = (await prisma.user.create({ data: completeClientData({ email: `api-other-${suffix}@test.local`, phone: "+380501112292" }) })).id;
    masseurId = (await prisma.user.create({ data: completeMasseurData({ email: `api-masseur-${suffix}@test.local` }) })).id;
    bookingId = (await prisma.booking.create({ data: { clientUserId: clientId, masseurId, clientName: "Test", clientPhone: "", slotStart: new Date("2030-01-01T10:00:00Z") } })).id;
  });
  afterAll(async () => { await prisma.booking.deleteMany({ where: { masseurId } }); await prisma.user.deleteMany({ where: { id: { in: [clientId, otherId, masseurId] } } }); await prisma.$disconnect(); });
  it("returns private no-store data only to participants and a uniform 404 to others", async () => {
    const call = (id: string) => GET(new Request("http://test"), { params: Promise.resolve({ id }) });
    gate.userId = otherId; gate.portal = "client";
    const forbidden = await call(bookingId); const missing = await call("notexisting");
    expect(forbidden.status).toBe(404); expect(await forbidden.json()).toEqual(await missing.json());
    gate.userId = clientId;
    const own = await call(bookingId); expect(own.status).toBe(200); expect(own.headers.get("cache-control")).toBe("private, no-store");
    gate.userId = masseurId; gate.portal = "masseur";
    expect((await call(bookingId)).status).toBe(200);
  });
});
