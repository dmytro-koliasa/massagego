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
      publicProfileEnabled: true,
      name: "Олена Коваленко",
      servicePlaces: '["private_office"]',
      massageTypes: '["thai"]',
      professionLabels: '["masseur"]',
      phone: PHONE,
      emailVerified: new Date("2030-01-01T00:00:00.000Z"),
      cityPlaceId: "test-place-1",
      blockedAt: null,
      deletedAt: null,
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({
      getPublicMasseurProfile,
      getPublicNearestAvailability,
      listPublicMasseurPages,
    } = await import("@/lib/public-masseur-profile"));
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
    await setState({ communicationLanguages: '["pl","invalid","en","pl"]' });
    const profile = await getPublicMasseurProfile(slug);
    expect(profile?.communicationLanguages).toEqual(["pl", "en"]);
    expect(profile).not.toBeNull();
    expect(profile?.name).toBe("Олена Коваленко");
    expect(profile?.massageTypes).toEqual(["thai"]);
    expect(profile?.servicePlaces).toEqual(["private_office"]);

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
        "yearsOfExperience",
        "acceptsChildren",
        "servicePlaces",
        "professionLabels",
        "communicationLanguages",
        "socialNetworks",
        "name",
        "slug",
      ].sort(),
    );
    expect(profile?.socialNetworks).toEqual([]);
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
    expect(Object.keys(availability ?? {}).sort()).toEqual([
      "hasFreeTime",
      "labels",
    ]);
  });

  it.each([
    ["the switch is off", { publicProfileEnabled: false }],
    ["the profile has no name", { name: null }],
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
        name: true,
        cityPlaceId: true,
        servicePlaces: true,
        massageTypes: true,
        professionLabels: true,
        phone: true,
        emailVerified: true,
        blockedAt: true,
        deletedAt: true,
        _count: { select: { availabilitySlots: true, addresses: true } },
      },
    });
    expect(isPublicProfileVisible(row)).toBe(false);
  });

  it("returns null when no profession is stored (#285)", async () => {
    await reset();
    await setState({ professionLabels: "[]" });
    expect(await getPublicMasseurProfile(slug)).toBeNull();
  });

  it("returns null when a non-home place has no address (#282)", async () => {
    await reset();
    await prisma.masseurAddress.deleteMany({ where: { userId: masseurId } });
    expect(await getPublicMasseurProfile(slug)).toBeNull();
  });

  it("hides incomplete profiles on both direct links and restores visibility (#368)", async () => {
    const { getClientBookableMasseur } = await import("@/lib/client-bookable-masseur");
    const { getOwnPublicProfileState } = await import("@/lib/public-profile-state");
    await reset();
    await setState({
      servicePlaces: '["private_office","home_visit"]',
      massageTypes: "[]",
      homeVisitTravelNoteEn: "Call first",
      homeVisitTravelNoteUk: "Зателефонуйте",
    });
    expect(await getPublicMasseurProfile(slug)).toBeNull();
    expect(await getClientBookableMasseur(slug)).toBeNull();
    expect(await getClientBookableMasseur(masseurId)).toBeNull();
    expect((await listPublicMasseurPages()).some((page) => page.slug === slug)).toBe(false);
    expect(await getOwnPublicProfileState(masseurId)).toMatchObject({
      enabled: true, visible: false, gaps: ["massage_type"],
    });

    await setState({ massageTypes: '["custom:Sport"]' });
    const places = ["private_office", "home_visit"];
    expect((await getClientBookableMasseur(slug))?.servicePlaces).toEqual(places);
    expect((await getPublicMasseurProfile(slug))?.servicePlaces).toEqual(places);
    expect((await getOwnPublicProfileState(masseurId))?.visible).toBe(true);
  });

  it("lists a home-visit-only masseur with no address (#282)", async () => {
    await reset();
    await prisma.masseurAddress.deleteMany({ where: { userId: masseurId } });
    await setState({
      servicePlaces: '["home_visit"]',
      homeVisitTravelNoteEn: "Call about travel",
      homeVisitTravelNoteUk: "Зателефонуйте щодо дороги",
    });
    const profile = await getPublicMasseurProfile(slug);
    expect(profile?.servicePlaces).toEqual(["home_visit"]);
    expect(JSON.stringify(profile)).not.toContain(ADDRESS);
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
      await prisma.masseurAddress.deleteMany({ where: { userId: masseurId } });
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
