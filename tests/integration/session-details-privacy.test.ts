import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";
const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
describe.skipIf(!url)("session details authorization and privacy", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let details: typeof import("@/lib/session-details.server").getSessionDetails;
  let clientId = "", masseurId = "", strangerId = "", bookingId = "";
  const start = new Date("2030-01-01T12:00:00Z");
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ getSessionDetails: details } = await import("@/lib/session-details.server"));
    const suffix = `${Date.now()}`;
    clientId = (await prisma.user.create({ data: completeClientData({ email: `detail-client-${suffix}@test.local`, phone: "+380501112222", communicationLanguages: '["en"]' }) })).id;
    masseurId = (await prisma.user.create({ data: completeMasseurData({ email: `detail-masseur-${suffix}@test.local`, phone: "+380501113333", communicationLanguages: '["uk"]' }) })).id;
    strangerId = (await prisma.user.create({ data: completeClientData({ email: `detail-stranger-${suffix}@test.local`, phone: "+380501114444" }) })).id;
    bookingId = (await prisma.booking.create({ data: { clientUserId: clientId, masseurId, clientName: "Old name", clientPhone: "+380501110000", clientAddress: "Private address", servicePlace: "home_visit", note: "Private note", slotStart: start } })).id;
  });
  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { masseurId } });
    await prisma.user.deleteMany({ where: { id: { in: [clientId, masseurId, strangerId] } } });
    await prisma.$disconnect();
  });
  it("allows only participants and uses the client's current phone", async () => {
    expect(await details(bookingId, { userId: strangerId, portal: "client" }, new Date("2030-01-01T10:00:00Z"))).toBeNull();
    const result = await details(bookingId, { userId: masseurId, portal: "masseur" }, new Date("2030-01-01T10:00:00Z"));
    expect(result?.contact?.phone).toBe("+380501112222");
    expect(result?.clientAddress).toBe("Private address");
    expect(result?.note).toBe("Private note");
  });
  it("hides the other party's contacts and address after the end or cancellation", async () => {
    const after = await details(bookingId, { userId: masseurId, portal: "masseur" }, new Date("2030-01-01T13:00:00Z"));
    expect(after?.status).toBe("completed"); expect(after?.contact).toBeNull(); expect(after?.clientAddress).toBeNull();
    const own = await details(bookingId, { userId: clientId, portal: "client" }, new Date("2030-01-01T13:00:00Z"));
    expect(own?.clientAddress).toBe("Private address"); expect(own?.contact).toBeNull();
    await prisma.booking.update({ where: { id: bookingId }, data: { status: "cancelled", cancelledBy: "client", cancelledAt: new Date(), cancelReason: "other", cancelReasonText: "Private reason" } });
    const cancelled = await details(bookingId, { userId: masseurId, portal: "masseur" }, new Date("2030-01-01T10:00:00Z"));
    expect(cancelled?.status).toBe("cancelled"); expect(cancelled?.clientAddress).toBeNull(); expect(cancelled?.contact).toBeNull();
  });
  it("does not disclose retained text when the author has deleted their account", async () => {
    await prisma.user.update({ where: { id: clientId }, data: { deletedAt: new Date() } });
    const result = await details(bookingId, { userId: masseurId, portal: "masseur" }, new Date("2030-01-01T10:00:00Z"));
    expect(result?.note).toBeNull(); expect(result?.cancelReasonText).toBeNull(); expect(result?.clientName).toBeNull();
  });
});
