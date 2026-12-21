/**
 * #381 — favorite masseurs: add, repeat, remove, limit, visibility and privacy.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EMPTY_CATALOG_FILTERS } from "@/lib/catalog-filters";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("favorite masseurs (#381)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let favorites: typeof import("@/lib/favorites");
  let queryMasseurCatalog: typeof import("@/lib/masseur-catalog-query").queryMasseurCatalog;

  const tag = `${Date.now()}`;
  const placeId = `fav-${tag}`;
  const userIds: string[] = [];
  const masseurIds: string[] = [];
  let clientA = "";
  let clientB = "";

  async function createMasseur(index: number, extra: Record<string, unknown> = {}) {
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `fav-m${index}-${tag}@test.local`,
        phone: `+3806${String(index).padStart(2, "0")}${String(Date.now()).slice(-6)}`,
        slug: `fav-m${index}-${tag}`,
        name: `Fav Masseur ${index} ${tag}`,
        cityPlaceId: placeId,
        ...extra,
      }),
    });
    await prisma.availabilitySlot.create({
      data: {
        masseurId: masseur.id,
        start: new Date(Date.now() + 5 * 86_400_000),
        end: new Date(Date.now() + 5 * 86_400_000 + 3_600_000),
      },
    });
    userIds.push(masseur.id);
    masseurIds.push(masseur.id);
    return masseur.id;
  }

  async function createClient(key: string) {
    const client = await prisma.user.create({
      data: completeClientData({
        email: `fav-c-${key}-${tag}@test.local`,
        phone: `+3807${key}${String(Date.now()).slice(-6)}`,
        cityPlaceId: placeId,
      }),
    });
    userIds.push(client.id);
    return client.id;
  }

  const catalog = (clientUserId: string, fav: boolean) =>
    queryMasseurCatalog({
      clientUserId,
      city: `id:${placeId}`,
      filters: { ...EMPTY_CATALOG_FILTERS, fav },
    });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    favorites = await import("@/lib/favorites");
    ({ queryMasseurCatalog } = await import("@/lib/masseur-catalog-query"));
    clientA = await createClient("1");
    clientB = await createClient("2");
  });

  afterAll(async () => {
    await prisma.availabilitySlot.deleteMany({ where: { masseurId: { in: masseurIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("adds once, repeats safely and removes", async () => {
    const id = await createMasseur(1);
    expect(await favorites.addFavorite({ clientUserId: clientA, masseurId: id })).toMatchObject({
      favorite: true,
      count: 1,
    });
    expect(await favorites.addFavorite({ clientUserId: clientA, masseurId: id })).toMatchObject({
      favorite: true,
      count: 1,
    });
    expect(await prisma.favoriteMasseur.count({ where: { clientUserId: clientA } })).toBe(1);
    expect(await favorites.isFavorite(clientA, id)).toBe(true);

    expect(await favorites.removeFavorite({ clientUserId: clientA, masseurId: id })).toMatchObject({
      favorite: false,
      count: 0,
    });
    // Removing a missing row is not an error.
    expect(await favorites.removeFavorite({ clientUserId: clientA, masseurId: id })).toMatchObject({
      favorite: false,
    });
    expect(await favorites.isFavorite(clientA, id)).toBe(false);
  });

  it("keeps each client's list private", async () => {
    const id = await createMasseur(2);
    await favorites.addFavorite({ clientUserId: clientA, masseurId: id });
    expect(await favorites.isFavorite(clientB, id)).toBe(false);
    expect((await catalog(clientB, true)).masseurs).toEqual([]);
    const list = (await catalog(clientA, true)).masseurs;
    expect(list.map((m) => m.id)).toContain(id);
    expect(list.every((m) => m.favorite)).toBe(true);
    // The flag is per client in the full list too.
    const all = (await catalog(clientB, false)).masseurs.find((m) => m.id === id);
    expect(all?.favorite).toBe(false);
    await favorites.removeFavorite({ clientUserId: clientA, masseurId: id });
  });

  it("refuses a masseur who is not listed", async () => {
    const hidden = await createMasseur(3, { emailVerified: null });
    await expect(
      favorites.addFavorite({ clientUserId: clientA, masseurId: hidden }),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      favorites.addFavorite({ clientUserId: clientA, masseurId: "no-such-id" }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(await prisma.favoriteMasseur.count({ where: { clientUserId: clientA } })).toBe(0);
  });

  it("refuses a masseur account as the saver and a blocked client", async () => {
    const id = await createMasseur(4);
    const other = await createMasseur(5);
    await expect(
      favorites.addFavorite({ clientUserId: other, masseurId: id }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const blocked = await createClient("3");
    await prisma.user.update({ where: { id: blocked }, data: { blockedAt: new Date() } });
    await expect(
      favorites.addFavorite({ clientUserId: blocked, masseurId: id }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("hides a favorite when the masseur stops being listed and shows it again", async () => {
    const id = await createMasseur(6);
    await favorites.addFavorite({ clientUserId: clientB, masseurId: id });
    await prisma.user.update({ where: { id }, data: { blockedAt: new Date() } });
    const hiddenList = await catalog(clientB, true);
    expect(hiddenList.masseurs.map((m) => m.id)).not.toContain(id);
    expect(hiddenList.total).toBe(
      hiddenList.masseurs.length,
    );
    // The record stays.
    expect(await prisma.favoriteMasseur.count({ where: { clientUserId: clientB, masseurUserId: id } })).toBe(1);
    await prisma.user.update({ where: { id }, data: { blockedAt: null } });
    expect((await catalog(clientB, true)).masseurs.map((m) => m.id)).toContain(id);
    await favorites.removeFavorite({ clientUserId: clientB, masseurId: id });
  });

  it("stops at 20 and does not count a repeat", async () => {
    const client = await createClient("4");
    const ids: string[] = [];
    for (let i = 0; i < favorites.FAVORITES_LIMIT + 1; i += 1) {
      ids.push(await createMasseur(10 + i));
    }
    for (const id of ids.slice(0, favorites.FAVORITES_LIMIT)) {
      await favorites.addFavorite({ clientUserId: client, masseurId: id });
    }
    await expect(
      favorites.addFavorite({ clientUserId: client, masseurId: ids[favorites.FAVORITES_LIMIT] }),
    ).rejects.toMatchObject({ code: "limit_reached" });
    // A repeat at the limit still succeeds.
    expect(
      await favorites.addFavorite({ clientUserId: client, masseurId: ids[0] }),
    ).toMatchObject({ favorite: true, count: favorites.FAVORITES_LIMIT });
    // After removing one there is room again.
    await favorites.removeFavorite({ clientUserId: client, masseurId: ids[0] });
    expect(
      await favorites.addFavorite({ clientUserId: client, masseurId: ids[favorites.FAVORITES_LIMIT] }),
    ).toMatchObject({ favorite: true });
  });

  it("parallel adds cannot pass the limit", async () => {
    const client = await createClient("5");
    const ids: string[] = [];
    for (let i = 0; i < favorites.FAVORITES_LIMIT + 3; i += 1) {
      ids.push(await createMasseur(40 + i));
    }
    const results = await Promise.allSettled(
      ids.map((id) => favorites.addFavorite({ clientUserId: client, masseurId: id })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(favorites.FAVORITES_LIMIT);
    expect(await prisma.favoriteMasseur.count({ where: { clientUserId: client } })).toBe(
      favorites.FAVORITES_LIMIT,
    );
  });

  it("deleting a masseur removes the records", async () => {
    const id = await createMasseur(80);
    await favorites.addFavorite({ clientUserId: clientA, masseurId: id });
    await prisma.availabilitySlot.deleteMany({ where: { masseurId: id } });
    await prisma.user.delete({ where: { id } });
    expect(await prisma.favoriteMasseur.count({ where: { masseurUserId: id } })).toBe(0);
  });

  it("deleting an account removes its favorites, as client and as masseur", async () => {
    const { deleteOwnAccount } = await import("@/lib/account-deletion");
    const keep = await createMasseur(90);
    const gone = await createMasseur(91);
    const client = await createClient("6");
    await favorites.addFavorite({ clientUserId: client, masseurId: keep });
    await favorites.addFavorite({ clientUserId: client, masseurId: gone });
    await favorites.addFavorite({ clientUserId: clientB, masseurId: gone });

    // The account is only marked deleted, so the records must be removed by hand.
    expect((await deleteOwnAccount({ userId: gone, portal: "masseur" })).ok).toBe(true);
    expect(await prisma.favoriteMasseur.count({ where: { masseurUserId: gone } })).toBe(0);
    expect(await prisma.favoriteMasseur.count({ where: { clientUserId: client } })).toBe(1);

    expect((await deleteOwnAccount({ userId: client, portal: "client" })).ok).toBe(true);
    expect(await prisma.favoriteMasseur.count({ where: { clientUserId: client } })).toBe(0);
  });
});
