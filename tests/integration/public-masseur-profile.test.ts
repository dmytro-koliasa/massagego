/** #235: the public profile query shows a masseur only when everything allows it. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

const PHONE = "+380509998877";
const ADDRESS = "17 Secret Lane";

describeDb("public masseur profile query (#235)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let getPublicMasseurProfile: typeof import("@/lib/public-masseur-profile").getPublicMasseurProfile;
  let getPublicNearestAvailability: typeof import("@/lib/public-masseur-profile").getPublicNearestAvailability;
  let listPublicMasseurPages: typeof import("@/lib/public-masseur-profile").listPublicMasseurPages;
  let sitemap: typeof import("@/app/sitemap").default;
  let isPublicProfileVisible: typeof import("@/lib/masseur-listing").isPublicProfileVisible;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const slug = `pub-${suffix}`;
  let masseurId = "";

  async function setState(data: Record<string, unknown>) {
    await prisma.user.update({ where: { id: masseurId }, data });
  }

  async function reset() {
    await prisma.availabilitySlot.deleteMany({ where: { masseurId } });
    await prisma.galleryImage.deleteMany({ where: { masseurId } });
    await prisma.availabilitySlot.create({
      data: {
        masseurId,
        start: new Date("2030-01-01T10:00:00.000Z"),
        end: new Date("2030-01-01T11:00:00.000Z"),
      },
    });
    await setState({
      publicProfileEnabled: true,
      nameEn: "Olena Kovalenko",
      nameUk: "Олена Коваленко",
      address: ADDRESS,
      phone: PHONE,
      emailVerified: new Date("2030-01-01T00:00:00.000Z"),
      cityPlaceId: "test-place-1",
      blockedAt: null,
      deletedAt: null,
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ getPublicMasseurProfile, getPublicNearestAvailability, listPublicMasseurPages } =
      await import("@/lib/public-masseur-profile"));
    ({ default: sitemap } = await import("@/app/sitemap"));
    ({ isPublicProfileVisible } = await import("@/lib/masseur-listing"));
    const masseur = await prisma.user.create({
      data: {
        ...completeMasseurData({
          email: `pub-${suffix}@test.local`,
          phone: PHONE,
        }),
        slug,
        massageTypes: '["thai"]',
      },
    });
    masseurId = masseur.id;
    await reset();
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({ where: { id: masseurId } });
    await prisma.$disconnect();
  });

  it("returns the card with no phone, address, email or id", async () => {
    await reset();
    const profile = await getPublicMasseurProfile(slug);
    expect(profile).not.toBeNull();
    expect(profile?.nameUk).toBe("Олена Коваленко");
    expect(profile?.massageTypes).toEqual(["thai"]);

    const serialized = JSON.stringify(profile);
    expect(serialized).not.toContain(PHONE);
    expect(serialized).not.toContain("380509998877");
    expect(serialized).not.toContain(ADDRESS);
    expect(serialized).not.toContain("@test.local");
    expect(Object.keys(profile ?? {}).sort()).toEqual(
      [
        "city",
        "cityNameEn",
        "cityNameUk",
        "descriptionEn",
        "descriptionUk",
        "galleryImages",
        "image",
        "massageTypes",
        "nameEn",
        "nameUk",
        "slug",
        "acceptsChildren",
        "yearsOfExperience",
      ].sort(),
    );
  });

  it("returns the nearest-time labels without phone, address or id (#281)", async () => {
    await reset();
    const availability = await getPublicNearestAvailability(slug);
    // The fixture slot is in 2030, outside the 120-day window, so nothing is bookable.
    expect(availability?.hasFreeTime).toBe(false);
    expect(availability?.labels.en).toBe("No free time");
    expect(availability?.labels.uk).toBe("Немає вільного часу");
    const serialized = JSON.stringify(availability);
    expect(serialized).not.toContain(PHONE);
    expect(serialized).not.toContain(ADDRESS);
    expect(serialized).not.toContain(masseurId);
    expect(Object.keys(availability ?? {}).sort()).toEqual(["hasFreeTime", "labels"]);

    await setState({ publicProfileEnabled: false });
    expect(await getPublicNearestAvailability(slug)).toBeNull();
  });

  it.each([
    ["the switch is off", { publicProfileEnabled: false }],
    ["the profile has no name", { nameEn: null, nameUk: null }],
    ["the address is missing", { address: "" }],
    ["the phone is missing", { phone: "" }],
    ["the city is missing", { cityPlaceId: null }],
    ["the email is not verified", { emailVerified: null }],
    ["the masseur is blocked", { blockedAt: new Date() }],
    ["the masseur is deleted", { deletedAt: new Date() }],
  ])("returns null when %s", async (_label, change) => {
    await reset();
    await setState(change);
    expect(await getPublicMasseurProfile(slug)).toBeNull();
    // The pure rule agrees with the database query.
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: masseurId },
      select: {
        publicProfileEnabled: true,
        slug: true,
        nameEn: true,
        nameUk: true,
        cityPlaceId: true,
        address: true,
        phone: true,
        emailVerified: true,
        blockedAt: true,
        deletedAt: true,
        _count: { select: { availabilitySlots: true } },
      },
    });
    expect(isPublicProfileVisible(row)).toBe(false);
  });

  it("returns null without any availability", async () => {
    await reset();
    await prisma.availabilitySlot.deleteMany({ where: { masseurId } });
    expect(await getPublicMasseurProfile(slug)).toBeNull();
  });

  it("returns null for an unknown slug and for the account id", async () => {
    await reset();
    expect(await getPublicMasseurProfile("no-such-masseur")).toBeNull();
    expect(await getPublicMasseurProfile(masseurId)).toBeNull();
  });

  it("lists gallery photos in order and drops a deleted one", async () => {
    await reset();
    await prisma.galleryImage.createMany({
      data: [
        { masseurId, url: "/uploads/gallery/b.png", width: 10, height: 10, sortOrder: 2 },
        { masseurId, url: "/uploads/gallery/a.png", width: 10, height: 10, sortOrder: 1 },
        { masseurId, url: "/uploads/gallery/c.png", width: 10, height: 10, sortOrder: 3 },
      ],
    });
    const first = await getPublicMasseurProfile(slug);
    expect(first?.galleryImages.map((image) => image.url)).toEqual([
      "/uploads/gallery/a.png",
      "/uploads/gallery/b.png",
      "/uploads/gallery/c.png",
    ]);

    await prisma.galleryImage.deleteMany({
      where: { masseurId, url: "/uploads/gallery/b.png" },
    });
    const second = await getPublicMasseurProfile(slug);
    expect(second?.galleryImages.map((image) => image.url)).toEqual([
      "/uploads/gallery/a.png",
      "/uploads/gallery/c.png",
    ]);
  });

  it("lists the page in the sitemap only while it is visible", async () => {
    const previous = process.env.SITE_URL;
    process.env.SITE_URL = "https://massage.example";
    try {
      await reset();
      expect((await listPublicMasseurPages()).map((page) => page.slug)).toContain(slug);
      expect((await sitemap()).map((entry) => entry.url)).toContain(
        `https://massage.example/masseur/${slug}`,
      );

      await setState({ publicProfileEnabled: false });
      expect((await listPublicMasseurPages()).map((page) => page.slug)).not.toContain(slug);
      expect((await sitemap()).map((entry) => entry.url)).not.toContain(
        `https://massage.example/masseur/${slug}`,
      );

      await reset();
      await setState({ address: "" });
      expect((await listPublicMasseurPages()).map((page) => page.slug)).not.toContain(slug);

      // The fixed pages stay in the sitemap.
      expect((await sitemap()).map((entry) => entry.url)).toContain(
        "https://massage.example/privacy",
      );
    } finally {
      if (previous === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = previous;
    }
  });
});
