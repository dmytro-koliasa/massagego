/**
 * #391 — seven catalog filters, applied on the server before counting and paging.
 */
import { DateTime } from "luxon";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { EMPTY_CATALOG_FILTERS, type CatalogFilters } from "@/lib/catalog-filters";
import {
  completeClientData,
  completeMasseurData,
  slotInsideBookingWindow,
} from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("catalog filters (#391)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let queryMasseurCatalog: typeof import("@/lib/masseur-catalog-query").queryMasseurCatalog;

  const tag = `${Date.now()}`;
  const placeId = `filters-${tag}`;
  const ids: Record<string, string> = {};
  const userIds: string[] = [];
  let clientId = "";

  // 14 days ahead, 10:00 UTC = 12:00 in Kyiv.
  const day = slotInsideBookingWindow(14, 10);
  const date = DateTime.fromJSDate(day, { zone: "Europe/Kyiv" }).toISODate()!;
  const hour = (offset: number) => new Date(day.getTime() + offset * 3_600_000);

  const search = async (filters: Partial<CatalogFilters>, extra: { page?: number; pageSize?: number } = {}) =>
    queryMasseurCatalog({
      clientUserId: clientId,
      city: `id:${placeId}`,
      filters: { ...EMPTY_CATALOG_FILTERS, ...filters },
      ...extra,
    });
  const found = async (filters: Partial<CatalogFilters>) =>
    (await search(filters)).masseurs.map((m) => m.id).sort();
  const only = (...names: string[]) => names.map((n) => ids[n]).sort();

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ queryMasseurCatalog } = await import("@/lib/masseur-catalog-query"));

    const masseurs: Array<[string, Record<string, unknown>, Date[]]> = [
      ["anna", {
        name: `Anna Kovalenko ${tag}`, massageTypes: '["thai"]', servicePlaces: '["clinic"]',
        communicationLanguages: '["uk","en"]', acceptsChildren: true,
      }, [hour(0), hour(48)]],
      ["boris", {
        name: `Boris Petrenko ${tag}`, massageTypes: '["classic"]', servicePlaces: '["home_visit"]',
        communicationLanguages: '["en"]', homeVisitMinHours: 2,
        homeVisitTravelNoteEn: "Call", homeVisitTravelNoteUk: "Дзвінок", addresses: undefined,
      }, [hour(0)]],
      ["dana", {
        name: `Dana Shevchenko ${tag}`, massageTypes: '["classic","thai"]', servicePlaces: '["home_visit"]',
        communicationLanguages: '["pl"]', homeVisitMinHours: 2,
        homeVisitTravelNoteEn: "Call", homeVisitTravelNoteUk: "Дзвінок", addresses: undefined,
      }, [hour(0), hour(1)]],
    ];
    for (const [index, [key, data, slots]] of masseurs.entries()) {
      const masseur = await prisma.user.create({
        data: completeMasseurData({
          email: `flt-${key}-${tag}@test.local`,
          phone: `+3805${index}${String(Date.now()).slice(-7)}`,
          slug: `flt-${key}-${tag}`,
          cityPlaceId: placeId,
          ...data,
        }),
      });
      ids[key] = masseur.id;
      userIds.push(masseur.id);
      await prisma.availabilitySlot.createMany({
        data: slots.map((start) => ({
          masseurId: masseur.id, start, end: new Date(start.getTime() + 3_600_000),
        })),
      });
    }
    // A soon slot for Anna only: the others are 14 days away.
    await prisma.availabilitySlot.create({
      data: { masseurId: ids.anna, start: slotInsideBookingWindow(2, 10), end: slotInsideBookingWindow(2, 11) },
    });
    const client = await prisma.user.create({
      data: completeClientData({
        email: `flt-client-${tag}@test.local`,
        phone: `+38067${String(Date.now()).slice(-7)}`,
        cityPlaceId: placeId,
      }),
    });
    clientId = client.id;
    userIds.push(clientId);
  });

  afterAll(async () => {
    await prisma.availabilitySlot.deleteMany({ where: { masseurId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("lists everyone without filters", async () => {
    expect(await found({})).toEqual(only("anna", "boris", "dana"));
  });

  it("matches any selected value inside one filter", async () => {
    expect(await found({ types: ["thai", "classic"] })).toEqual(only("anna", "boris", "dana"));
    expect(await found({ types: ["thai"] })).toEqual(only("anna", "dana"));
    expect(await found({ places: ["clinic", "home_visit"] })).toEqual(only("anna", "boris", "dana"));
    expect(await found({ langs: ["uk", "pl"] })).toEqual(only("anna", "dana"));
  });

  it("requires every filter at once", async () => {
    expect(await found({ types: ["thai"], places: ["home_visit"] })).toEqual(only("dana"));
    expect(await found({ types: ["thai"], kids: true })).toEqual(only("anna"));
    expect(await found({ types: ["thai"], kids: true, langs: ["pl"] })).toEqual([]);
  });

  it("finds a masseur by part of the name, ignoring case", async () => {
    expect(await found({ q: `kovalenko ${tag}` })).toEqual(only("anna"));
    expect(await found({ q: `TRENKO ${tag}` })).toEqual(only("boris"));
    expect(await found({ q: `enko ${tag}` })).toEqual(only("anna", "boris", "dana"));
    expect(await found({ q: "nobody-here" })).toEqual([]);
  });

  it("filters by free time on a date, in the masseur's zone", async () => {
    // Kyiv is UTC+2: 10:00 UTC is 12:00 there.
    // Boris has one hour but a home visit needs two in a row; Dana has two.
    expect(await found({ date, from: "12:00", to: "13:00" })).toEqual(only("anna", "dana"));
    expect(await found({ date, from: "13:00" })).toEqual([]);
    expect(await found({ date, from: "10:00", to: "12:00" })).toEqual([]); // `to` is exclusive
    expect(await found({ date })).toEqual(only("anna", "dana"));
  });

  it("needs a continuous block for a home visit and one hour otherwise", async () => {
    // Boris offers only a home visit and has a single hour: no match. Dana has two in a row.
    expect(await found({ date, places: ["home_visit"] })).toEqual(only("dana"));
    // Anna works in a clinic: one hour is enough.
    expect(await found({ date, places: ["clinic"] })).toEqual(only("anna"));
  });

  it("drops an hour that is booked or in time off", async () => {
    const booking = await prisma.booking.create({
      data: {
        masseurId: ids.anna, clientUserId: clientId, clientName: "Test Client",
        clientPhone: "+380501111111", slotStart: hour(0), servicePlace: "clinic", status: "confirmed",
      },
    });
    try {
      expect(await found({ date, places: ["clinic"] })).toEqual([]);
    } finally {
      await prisma.booking.delete({ where: { id: booking.id } });
    }
    const off = await prisma.timeOff.create({
      data: { masseurId: ids.anna, start: hour(-1), end: hour(2) },
    });
    try {
      expect(await found({ date, places: ["clinic"] })).toEqual([]);
    } finally {
      await prisma.timeOff.delete({ where: { id: off.id } });
    }
    expect(await found({ date, places: ["clinic"] })).toEqual(only("anna"));
  });

  it("means the next 7 days, not the calendar week", async () => {
    expect(await found({ soon: true })).toEqual(only("anna"));
  });

  it("counts and pages after filtering, and echoes the filters", async () => {
    const filters = { types: ["thai" as const] };
    const first = await search(filters, { pageSize: 1, page: 1 });
    const second = await search(filters, { pageSize: 1, page: 2 });
    expect([first.total, first.totalPages, second.page]).toEqual([2, 2, 2]);
    expect([...first.masseurs, ...second.masseurs].map((m) => m.id).sort()).toEqual(only("anna", "dana"));
    expect(first.totalAll).toBeGreaterThanOrEqual(3);
    expect(first.filters.types).toEqual(["thai"]);
    const beyond = await search(filters, { pageSize: 1, page: 9 });
    expect(beyond.page).toBe(2);
  });

  it("reads the schedule in batches, not once per card", async () => {
    const slots = vi.spyOn(prisma.availabilitySlot, "findMany");
    try {
      await search({ date });
      // One read for the filter and one for the nearest free time, whatever the number of cards.
      expect(slots.mock.calls.length).toBeLessThanOrEqual(2);
    } finally {
      slots.mockRestore();
    }
  });
});
