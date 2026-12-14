/** #235: the public page switch is off by default and only its owner can change it. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ userId: "" }));

// Keep real profile write limits, with a separate test client from other suites.
vi.mock("@/lib/request-ip", () => ({ getClientIp: () => "192.0.2.235" }));

vi.mock("@/auth/masseur", () => ({
  auth: async () => (session.userId ? { user: { id: session.userId } } : null),
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

function patch(body: unknown) {
  return new Request("http://test/api/masseur/public-profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describeDb("public profile switch (#235)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let route: typeof import("@/app/api/masseur/public-profile/route");
  const ids: string[] = [];
  let masseurId = "";
  let otherMasseurId = "";
  let clientId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    route = await import("@/app/api/masseur/public-profile/route");

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const masseur = await prisma.user.create({
      data: {
        ...completeMasseurData({
          email: `pp-owner-${suffix}@test.local`,
          phone: "+380501110001",
        }),
        slug: `pp-owner-${suffix}`,
      },
    });
    const other = await prisma.user.create({
      data: {
        ...completeMasseurData({
          email: `pp-other-${suffix}@test.local`,
          phone: "+380501110002",
        }),
        slug: `pp-other-${suffix}`,
      },
    });
    const client = await prisma.user.create({
      data: completeClientData({
        email: `pp-client-${suffix}@test.local`,
        phone: "+380501110003",
      }),
    });
    masseurId = masseur.id;
    otherMasseurId = other.id;
    clientId = client.id;
    ids.push(masseur.id, other.id, client.id);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it("is off by default", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { publicProfileEnabled: true },
    });
    expect(user.publicProfileEnabled).toBe(false);

    session.userId = masseurId;
    const response = await route.GET();
    const { state } = await response.json();
    expect(state.enabled).toBe(false);
    expect(state.visible).toBe(false);
  });

  it("switches on for the owner and reports what is missing", async () => {
    session.userId = masseurId;
    const response = await route.PATCH(patch({ enabled: true }));
    expect(response.status).toBe(200);
    const { state } = await response.json();
    expect(state.enabled).toBe(true);
    // No availability slot yet, so the page is still not visible.
    expect(state.visible).toBe(false);
    expect(state.gaps).toEqual(["availability"]);
  });

  it("becomes visible once the profile is listed", async () => {
    await prisma.availabilitySlot.create({
      data: {
        masseurId,
        start: new Date("2030-01-01T10:00:00.000Z"),
        end: new Date("2030-01-01T11:00:00.000Z"),
      },
    });
    session.userId = masseurId;
    const { state } = await (await route.GET()).json();
    expect(state.visible).toBe(true);
    expect(state.gaps).toEqual([]);
  });

  it("keeps the owner's switch on while the last type is missing (#368)", async () => {
    session.userId = masseurId;
    const where = { id: masseurId };
    await prisma.user.update({ where, data: { massageTypes: "[]" } });
    try {
      const { state } = await (await route.GET()).json();
      expect(state).toMatchObject({ enabled: true, visible: false, gaps: ["massage_type"] });
    } finally {
      await prisma.user.update({ where, data: { massageTypes: '["classic"]' } });
    }
    const { state } = await (await route.GET()).json();
    expect(state).toMatchObject({ enabled: true, visible: true, gaps: [] });
  });

  it("switches off again", async () => {
    session.userId = masseurId;
    const response = await route.PATCH(patch({ enabled: false }));
    const { state } = await response.json();
    expect(state.enabled).toBe(false);
    expect(state.visible).toBe(false);
  });

  it("does not touch another masseur", async () => {
    session.userId = masseurId;
    await route.PATCH(patch({ enabled: true }));
    const other = await prisma.user.findUniqueOrThrow({
      where: { id: otherMasseurId },
      select: { publicProfileEnabled: true },
    });
    expect(other.publicProfileEnabled).toBe(false);
  });

  it("refuses a client and a signed-out visitor", async () => {
    session.userId = clientId;
    expect((await route.PATCH(patch({ enabled: true }))).status).toBe(403);
    expect((await route.GET()).status).toBe(403);

    session.userId = "";
    expect((await route.PATCH(patch({ enabled: true }))).status).toBe(401);
    expect((await route.GET()).status).toBe(401);
  });

  it("rejects bad input", async () => {
    session.userId = masseurId;
    for (const body of [{}, { enabled: "yes" }, { enabled: 1 }, null]) {
      expect((await route.PATCH(patch(body))).status).toBe(400);
    }
  });
});
