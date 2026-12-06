/**
 * #285 — saving professions and hiding a profile that has none.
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
  nameEn: "Profession Masseur",
  nameUk: "Професія Масажист",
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

describeDb("profession labels (#285)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let patchProfile: typeof import("@/app/api/masseur/profile/route").PATCH;
  let getPublicMasseurProfile: typeof import("@/lib/public-masseur-profile").getPublicMasseurProfile;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const slug = `prof-${suffix}`;
  let masseurId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ PATCH: patchProfile } = await import("@/app/api/masseur/profile/route"));
    ({ getPublicMasseurProfile } = await import("@/lib/public-masseur-profile"));
    const masseur = await prisma.user.create({
      data: {
        ...completeMasseurData({
          email: `prof-${suffix}@test.local`,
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
        start: new Date("2030-06-01T10:00:00.000Z"),
        end: new Date("2030-06-01T11:00:00.000Z"),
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  }

  it("saves labels in constant order and shows them without the street", async () => {
    const saved = await patch({
      ...profileBody,
      professionLabels: ["osteopath", "masseur", "masseur"],
    });
    expect(saved.status).toBe(200);
    const savedJson = (await saved.json()) as {
      user: { professionLabels: string[] };
    };
    expect(savedJson.user.professionLabels).toEqual(["masseur", "osteopath"]);

    const visible = await getPublicMasseurProfile(slug);
    expect(visible?.professionLabels).toEqual(["masseur", "osteopath"]);
    expect(JSON.stringify(visible)).not.toContain("Khreshchatyk");
    expect(JSON.stringify(visible)).not.toContain("+380501112255");
  });

  it("rejects an empty list and leaves the stored labels", async () => {
    const rejected = await patch({ ...profileBody, professionLabels: [] });
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toEqual({ error: "profession_label_required" });
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { professionLabels: true },
    });
    expect(row.professionLabels).toBe('["masseur","osteopath"]');
  });

  it("leaves the stored labels when the field is omitted", async () => {
    const response = await patch(profileBody);
    expect(response.status).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { professionLabels: true },
    });
    expect(row.professionLabels).toBe('["masseur","osteopath"]');
  });

  it("hides the public page when no profession is stored", async () => {
    await prisma.user.update({
      where: { id: masseurId },
      data: { professionLabels: "[]" },
    });
    expect(await getPublicMasseurProfile(slug)).toBeNull();
  });
});
