/**
 * #284 — private client tags stay on the masseur who booked that client.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ masseurId: "" }));

vi.mock("@/auth/masseur", () => ({
  auth: async () =>
    session.masseurId
      ? { user: { id: session.masseurId, portal: "masseur" } }
      : null,
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("client tags (#284)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let getTags: typeof import("@/app/api/masseur/clients/[clientId]/tags/route").GET;
  let putTags: typeof import("@/app/api/masseur/clients/[clientId]/tags/route").PUT;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let masseurId = "";
  let otherMasseurId = "";
  let clientId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ GET: getTags, PUT: putTags } = await import(
      "@/app/api/masseur/clients/[clientId]/tags/route"
    ));
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `tags-masseur-${suffix}@test.local`,
        phone: `+38067${suffix.replace(/\D/g, "").slice(0, 7).padEnd(7, "1")}`,
      }),
    });
    const other = await prisma.user.create({
      data: completeMasseurData({
        email: `tags-other-${suffix}@test.local`,
        phone: `+38068${suffix.replace(/\D/g, "").slice(0, 7).padEnd(7, "2")}`,
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({
        email: `tags-client-${suffix}@test.local`,
        phone: `+38069${suffix.replace(/\D/g, "").slice(0, 7).padEnd(7, "3")}`,
      }),
    });
    masseurId = masseur.id;
    otherMasseurId = other.id;
    clientId = client.id;
    await prisma.booking.create({
      data: {
        masseurId,
        clientUserId: clientId,
        clientName: "Tag Client",
        clientPhone: "+380501111111",
      },
    });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.clientFeedback.deleteMany({
      where: { clientId },
    });
    await prisma.booking.deleteMany({
      where: { clientUserId: clientId },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [masseurId, otherMasseurId, clientId] } },
    });
  });

  function tagsRequest(method: "GET" | "PUT", body?: unknown) {
    return new Request(`http://localhost/api/masseur/clients/${clientId}/tags`, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  it("saves known tags for a booked client and hides them from everyone else", async () => {
    session.masseurId = "";
    const guest = await getTags(tagsRequest("GET"), {
      params: Promise.resolve({ clientId }),
    });
    expect(guest.status).toBe(401);

    session.masseurId = otherMasseurId;
    const stranger = await putTags(tagsRequest("PUT", { tags: ["polite"] }), {
      params: Promise.resolve({ clientId }),
    });
    expect(stranger.status).toBe(404);

    session.masseurId = masseurId;
    const rejected = await putTags(tagsRequest("PUT", { tags: ["late"] }), {
      params: Promise.resolve({ clientId }),
    });
    expect(rejected.status).toBe(400);
    expect(await prisma.clientFeedback.count({ where: { clientId } })).toBe(0);

    const saved = await putTags(
      tagsRequest("PUT", { tags: ["recommend", "on_time"] }),
      { params: Promise.resolve({ clientId }) },
    );
    expect(saved.status).toBe(200);
    await expect(saved.json()).resolves.toEqual({
      tags: ["on_time", "recommend"],
    });

    const row = await prisma.clientFeedback.findUnique({
      where: { masseurId_clientId: { masseurId, clientId } },
    });
    expect(row?.tags).toBe('["on_time","recommend"]');

    session.masseurId = otherMasseurId;
    const hidden = await getTags(tagsRequest("GET"), {
      params: Promise.resolve({ clientId }),
    });
    expect(hidden.status).toBe(404);
    const hiddenBody = await hidden.json();
    expect(JSON.stringify(hiddenBody)).not.toContain("on_time");
  });
});
