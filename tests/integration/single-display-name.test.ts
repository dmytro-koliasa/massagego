/**
 * #315 / #323 — one display name: PATCH writes `name`, rejects the old En/Uk
 * pair, no longer echoes it, and the public card shows the same string.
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
  phone: "+380501112266",
  timezone: "Europe/Kyiv",
};

describeDb("single display name (#315)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let patchProfile: typeof import("@/app/api/masseur/profile/route").PATCH;
  let getPublicMasseurProfile: typeof import("@/lib/public-masseur-profile").getPublicMasseurProfile;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const slug = `single-name-${suffix}`;
  let masseurId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ PATCH: patchProfile } = await import("@/app/api/masseur/profile/route"));
    ({ getPublicMasseurProfile } = await import("@/lib/public-masseur-profile"));
    const masseur = await prisma.user.create({
      data: {
        ...completeMasseurData({
          email: `single-name-${suffix}@test.local`,
          phone: "+380501112266",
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
        start: new Date("2030-06-03T10:00:00.000Z"),
        end: new Date("2030-06-03T11:00:00.000Z"),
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

  it("persists `name` and shows it on the public card", async () => {
    const response = await patch({ ...profileBody, name: "Олена Smith" });
    expect(response.status).toBe(200);
    const { user } = await response.json();
    expect(user.name).toBe("Олена Smith");
    expect(user).not.toHaveProperty("nameEn");
    expect(user).not.toHaveProperty("nameUk");
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { name: true },
    });
    expect(row.name).toBe("Олена Smith");
    expect(await getPublicMasseurProfile(slug)).toMatchObject({
      name: "Олена Smith",
    });
  });

  it.each([
    ["nameEn", { nameEn: "Olena" }],
    ["nameUk", { nameUk: "Олена" }],
  ])("rejects %s on write and keeps the stored name", async (_key, extra) => {
    expect((await patch({ ...profileBody, name: "Kept Name" })).status).toBe(200);
    const rejected = await patch({ ...profileBody, ...extra });
    expect(rejected.status).toBe(400);
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { name: true },
    });
    expect(row.name).toBe("Kept Name");
  });
});
