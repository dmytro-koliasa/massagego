/**
 * #403 — one city stored under two place IDs has one catalog filter.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  completeClientData,
  completeMasseurData,
  slotInsideBookingWindow,
} from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ userId: "", portal: "admin" }));

vi.mock("@/auth/admin", () => ({
  auth: async () =>
    session.userId
      ? { user: { id: session.userId, portal: session.portal, adminMfaScope: "full" } }
      : null,
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("city identity (#403)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let queryMasseurCatalog: typeof import("@/lib/masseur-catalog-query").queryMasseurCatalog;
  let getCities: typeof import("@/app/api/admin/cities/route").GET;

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const oldId = `city-a-${suffix}`;
  const newId = `city-b-${suffix}`;
  const farId = `city-c-${suffix}`;
  // A random spot, so rows left by other tests are never within 10 km.
  const lat = -60 - Math.random() * 10;
  const lon = 100 + Math.random() * 40;
  // Digits only, so each name is in one script.
  const tag = `${Date.now()}`;
  const nameUk = `Місто ${tag}`;
  const nameEn = `Town ${tag}`;
  const userIds: string[] = [];
  const masseurIds: string[] = [];
  let clientId = "";
  let adminId = "";

  const city = (placeId: string, name: string, offsetKm = 0) => ({
    city: name,
    cityPlaceId: placeId,
    cityCountryCode: "UA",
    cityNameEn: name,
    cityNameUk: name,
    cityLat: lat + offsetKm / 111.195,
    cityLon: lon,
  });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ queryMasseurCatalog } = await import("@/lib/masseur-catalog-query"));
    ({ GET: getCities } = await import("@/app/api/admin/cities/route"));

    const masseurs = [
      city(oldId, nameEn),
      city(newId, nameUk, 0.5),
      city(newId, nameUk, 0.5),
      // Same name, 5 km away: another place.
      city(farId, nameEn, 5),
    ];
    for (const [index, data] of masseurs.entries()) {
      const masseur = await prisma.user.create({
        data: completeMasseurData({
          email: `city-m${index}-${suffix}@test.local`,
          phone: `+3805${index}${String(Date.now()).slice(-7)}`,
          slug: `city-${index}-${suffix}`,
          ...data,
        }),
      });
      masseurIds.push(masseur.id);
      const start = slotInsideBookingWindow(14, 10);
      await prisma.availabilitySlot.create({
        data: { masseurId: masseur.id, start, end: new Date(start.getTime() + 3_600_000) },
      });
    }
    const client = await prisma.user.create({
      data: completeClientData({
        email: `city-c-${suffix}@test.local`,
        phone: `+38067${String(Date.now()).slice(-7)}`,
        preferredLocale: "uk",
        ...city(oldId, nameEn),
      }),
    });
    const admin = await prisma.user.create({
      data: { email: `city-admin-${suffix}@test.local`, portal: "admin", name: "City Admin" },
    });
    clientId = client.id;
    adminId = admin.id;
    userIds.push(...masseurIds, clientId, adminId);
  });

  afterAll(async () => {
    await prisma.availabilitySlot.deleteMany({ where: { masseurId: { in: masseurIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("finds both IDs from the old link, the new one and the client's default", async () => {
    for (const requested of [`id:${oldId}`, `id:${newId}`, oldId, undefined]) {
      const result = await queryMasseurCatalog({ clientUserId: clientId, city: requested });
      expect(result.total).toBe(3);
      expect(result.masseurs.map((m) => m.id).sort()).toEqual(masseurIds.slice(0, 3).sort());
    }
    const result = await queryMasseurCatalog({ clientUserId: clientId });
    // newId has more listed masseurs, so it stands for the group.
    expect(result.cityFilter).toBe(`id:${newId}`);
    expect(result.defaultCityFilter).toBe(`id:${newId}`);
  });

  it("shows one option per city, named in each language, and keeps places apart", async () => {
    const result = await queryMasseurCatalog({ clientUserId: clientId, city: "all" });
    const mine = result.cities.filter((c) => c.labels.en.includes(tag));
    expect(mine.map((c) => c.value).sort()).toEqual([`id:${farId}`, `id:${newId}`].sort());
    const merged = mine.find((c) => c.value === `id:${newId}`);
    expect(merged?.labels).toEqual({ en: nameEn, uk: nameUk });
    expect(merged?.label).toBe(nameUk);
    const far = await queryMasseurCatalog({ clientUserId: clientId, city: `id:${farId}` });
    expect(far.total).toBe(1);
  });

  it("paginates across both IDs", async () => {
    const query = (page: number) =>
      queryMasseurCatalog({ clientUserId: clientId, city: `id:${oldId}`, page, pageSize: 2 });
    const [first, second] = [await query(1), await query(2)];
    expect(first.totalPages).toBe(2);
    expect([...first.masseurs, ...second.masseurs].map((m) => m.id).sort()).toEqual(
      masseurIds.slice(0, 3).sort(),
    );
  });

  it("takes no names or links from a profile that is not listed", async () => {
    const stranger = await prisma.user.create({
      data: completeClientData({
        email: `city-x-${suffix}@test.local`,
        phone: `+38063${String(Date.now()).slice(-7)}`,
        ...city(newId, `Спам ${suffix}`, 2.5),
      }),
    });
    userIds.push(stranger.id);

    const result = await queryMasseurCatalog({ clientUserId: clientId, city: "all" });
    expect(result.cities.find((c) => c.value === `id:${newId}`)?.labels).toEqual({
      en: nameEn,
      uk: nameUk,
    });
    expect((await queryMasseurCatalog({ clientUserId: clientId, city: `id:${farId}` })).total).toBe(1);
  });

  it("reports merged and suspicious places to an admin only", async () => {
    for (const actor of [
      { userId: "", portal: "admin" },
      { userId: clientId, portal: "client" },
    ]) {
      Object.assign(session, actor);
      expect([401, 403]).toContain((await getCities()).status);
    }

    Object.assign(session, { userId: adminId, portal: "admin" });
    const response = await getCities();
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("@test.local");
    const body = JSON.parse(text) as {
      merged: Array<{ ids: string[]; clients: number; masseurs: number }>;
      suspicious: Array<Array<{ ids: string[] }>>;
    };
    expect(body.merged.find((g) => g.ids.includes(oldId))).toMatchObject({
      ids: [oldId, newId],
      clients: 2,
      masseurs: 3,
    });
    expect(body.suspicious.map((pair) => pair.map((g) => g.ids.join()))).toContainEqual([
      `${oldId},${newId}`,
      farId,
    ]);
  });
});
