/** #336: the signed-in booking page loader omits unlisted masseurs entirely. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

const PHONE = "+380509998877";
const ADDRESS = "17 Secret Lane";
const SOCIAL_URL = "https://instagram.com/secret-masseur";

describeDb("client bookable masseur (#336)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let getClientBookableMasseur: typeof import("@/lib/client-bookable-masseur").getClientBookableMasseur;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const slug = `book-${suffix}`;
  let masseurId = "";

  async function setState(data: Record<string, unknown>) {
    await prisma.user.update({ where: { id: masseurId }, data });
  }

  async function reset() {
    await prisma.availabilitySlot.deleteMany({ where: { masseurId } });
    await prisma.masseurAddress.deleteMany({ where: { userId: masseurId } });
    await prisma.availabilitySlot.create({
      data: {
        masseurId,
        start: new Date("2030-01-01T10:00:00.000Z"),
        end: new Date("2030-01-01T11:00:00.000Z"),
      },
    });
    await prisma.masseurAddress.create({
      data: { userId: masseurId, text: ADDRESS, sortOrder: 0 },
    });
    await setState({
      name: "Олена Коваленко",
      slug,
      servicePlaces: '["private_office"]',
      professionLabels: '["masseur"]',
      phone: PHONE,
      emailVerified: new Date("2030-01-01T00:00:00.000Z"),
      cityPlaceId: "test-place-1",
      blockedAt: null,
      deletedAt: null,
      socialLinks: JSON.stringify([
        { network: "instagram", url: SOCIAL_URL },
      ]),
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ getClientBookableMasseur } = await import(
      "@/lib/client-bookable-masseur"
    ));
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `book-${suffix}@test.local`,
        phone: PHONE,
        slug,
      }),
    });
    masseurId = masseur.id;
    await reset();
  });

  afterAll(async () => {
    if (!prisma || !masseurId) return;
    await prisma.user.deleteMany({ where: { id: masseurId } });
    await prisma.$disconnect();
  });

  it("returns phone, address, and social URLs for a listed masseur", async () => {
    await reset();
    await setState({ communicationLanguages: '["uk","it"]' });
    const profile = await getClientBookableMasseur(slug);
    expect(profile?.communicationLanguages).toEqual(["uk", "it"]);
    expect(profile?.phone).toBe(PHONE);
    expect(profile?.addresses).toEqual([ADDRESS]);
    expect(profile?.socialLinks).toEqual([
      { network: "instagram", url: SOCIAL_URL },
    ]);

    const byId = await getClientBookableMasseur(masseurId);
    expect(byId?.slug).toBe(slug);
    expect(byId?.phone).toBe(PHONE);
  });

  it.each([
    ["the masseur is blocked", { blockedAt: new Date() }],
    ["the masseur is deleted", { deletedAt: new Date() }],
    ["the profile has no name", { name: null }],
    ["the phone is missing", { phone: "" }],
  ])("returns null when %s, by slug and by id", async (_label, change) => {
    await reset();
    await setState(change);
    expect(await getClientBookableMasseur(slug)).toBeNull();
    expect(await getClientBookableMasseur(masseurId)).toBeNull();

    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { phone: true, socialLinks: true },
    });
    const leaked = JSON.stringify(await getClientBookableMasseur(masseurId));
    expect(leaked).not.toContain(PHONE);
    expect(leaked).not.toContain(SOCIAL_URL);
    expect(leaked).not.toContain(ADDRESS);
    expect(row.phone === PHONE || row.phone === "").toBe(true);
  });
});
