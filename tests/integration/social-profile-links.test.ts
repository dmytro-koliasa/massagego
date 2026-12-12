/**
 * #310 — social links persist on masseur profile; public DTO has networks only.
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
  name: "Social Masseur",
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

const INSTAGRAM = "https://instagram.com/massagego_social_test";

describeDb("social profile links (#310)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let patchProfile: typeof import("@/app/api/masseur/profile/route").PATCH;
  let getPublicMasseurProfile: typeof import("@/lib/public-masseur-profile").getPublicMasseurProfile;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const slug = `social-${suffix}`;
  let masseurId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ PATCH: patchProfile } = await import("@/app/api/masseur/profile/route"));
    ({ getPublicMasseurProfile } = await import("@/lib/public-masseur-profile"));
    const masseur = await prisma.user.create({
      data: {
        ...completeMasseurData({
          email: `social-${suffix}@test.local`,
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
  }, 60_000);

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

  it("saves links, exposes networks-only on public, clears with []", async () => {
    const saved = await patch({
      ...profileBody,
      socialLinks: [{ network: "instagram", url: INSTAGRAM }],
    });
    expect(saved.status).toBe(200);
    const savedJson = (await saved.json()) as {
      user: { socialLinks: { network: string; url: string }[] };
    };
    expect(savedJson.user.socialLinks).toEqual([
      { network: "instagram", url: INSTAGRAM },
    ]);

    const visible = await getPublicMasseurProfile(slug);
    expect(visible?.socialNetworks).toEqual(["instagram"]);
    const serialized = JSON.stringify(visible);
    expect(serialized).not.toContain(INSTAGRAM);
    expect(serialized).not.toContain("url");

    const cleared = await patch({ ...profileBody, socialLinks: [] });
    expect(cleared.status).toBe(200);
    expect(await getPublicMasseurProfile(slug)).toMatchObject({
      socialNetworks: [],
    });
  });

  it("rejects invalid URLs and leaves stored links", async () => {
    expect(
      (
        await patch({
          ...profileBody,
          socialLinks: [{ network: "telegram", url: "https://t.me/ok" }],
        })
      ).status,
    ).toBe(200);

    const rejected = await patch({
      ...profileBody,
      socialLinks: [{ network: "instagram", url: "http://insecure.example" }],
    });
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toEqual({ error: "invalid_social_link" });

    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { socialLinks: true },
    });
    expect(row.socialLinks).toContain("telegram");
    expect(row.socialLinks).toContain("https://t.me/ok");
  });

  it("leaves stored links when socialLinks is omitted", async () => {
    const response = await patch(profileBody);
    expect(response.status).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: { socialLinks: true },
    });
    expect(row.socialLinks).toContain("telegram");
  });
});
