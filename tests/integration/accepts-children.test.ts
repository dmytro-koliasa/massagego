/**
 * #279 — saving the accepts-children flag and showing it on the public card.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ masseurId: "" }));

vi.mock("@/auth/masseur", () => ({
  auth: async () => ({ user: { id: session.masseurId } }),
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

const profileBody = {
  nameEn: "Children Masseur",
  nameUk: "Діти Масажист",
  city: {
    placeId: "place-1",
    countryCode: "UA",
    nameEn: "Kyiv",
    nameUk: "Київ",
    lat: 50.45,
    lon: 30.52,
  },
  servicePlaces: ["private_office"],
  addresses: ["Khreshchatyk 1"],
  phone: "+380501112255",
  timezone: "Europe/Kyiv",
};

describeDb("accepts children (#279)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let patchProfile: typeof import("@/app/api/masseur/profile/route").PATCH;
  let getPublicMasseurProfile: typeof import("@/lib/public-masseur-profile").getPublicMasseurProfile;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const slug = `children-${suffix}`;
  let masseurId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ PATCH: patchProfile } = await import("@/app/api/masseur/profile/route"));
    ({ getPublicMasseurProfile } = await import("@/lib/public-masseur-profile"));
    const masseur = await prisma.user.create({
      data: {
        ...completeMasseurData({
          email: `children-${suffix}@test.local`,
          phone: "+380501112255",
        }),
        slug,
        publicProfileEnabled: true,
      },
    });
    masseurId = masseur.id;
    session.masseurId = masseur.id;
    await prisma.availabilitySlot.create({
      data: {
        masseurId,
        start: new Date("2030-06-02T10:00:00.000Z"),
        end: new Date("2030-06-02T11:00:00.000Z"),
      },
    });
  });

  afterAll(async () => {
    if (!prisma) return;
    if (masseurId) await prisma.user.deleteMany({ where: { id: masseurId } });
    await prisma.$disconnect();
  });

  function patch(body: Record<string, unknown>) {
    return patchProfile(
      new Request("http://test/api/masseur/profile", {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    );
  }

  it("turns the flag on, shows it publicly, then turns it off", async () => {
    const saved = await patch({ ...profileBody, acceptsChildren: true });
    expect(saved.status).toBe(200);
    const savedJson = (await saved.json()) as {
      user: { acceptsChildren: boolean };
    };
    expect(savedJson.user.acceptsChildren).toBe(true);
    expect(await getPublicMasseurProfile(slug)).toMatchObject({
      acceptsChildren: true,
    });

    const cleared = await patch({ ...profileBody, acceptsChildren: false });
    expect(cleared.status).toBe(200);
    expect(await getPublicMasseurProfile(slug)).toMatchObject({
      acceptsChildren: false,
    });
  });

  it("rejects a non-boolean and leaves the stored flag", async () => {
    expect((await patch({ ...profileBody, acceptsChildren: true })).status).toBe(200);
    const rejected = await patch({ ...profileBody, acceptsChildren: "yes" });
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toEqual({ error: "invalid_accepts_children" });
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { acceptsChildren: true },
    });
    expect(row.acceptsChildren).toBe(true);
  });

  it("leaves the stored flag when the field is omitted", async () => {
    const response = await patch(profileBody);
    expect(response.status).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { acceptsChildren: true },
    });
    expect(row.acceptsChildren).toBe(true);
  });
});
