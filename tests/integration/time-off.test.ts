import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dbUrl = process.env.TEST_DATABASE_URL;
if (dbUrl) process.env.DATABASE_URL = dbUrl;
const state = vi.hoisted(() => ({ masseur: "" }));
vi.mock("@/auth/masseur", () => ({ auth: async () => (state.masseur ? { user: { id: state.masseur } } : null) }));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn, revalidatePath: () => {}, revalidateTag: () => {} }));

const DAY = 24 * 3_600_000;
const describeDb = dbUrl ? describe : describe.skip;
describeDb("masseur time off", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let timeOff: typeof import("@/lib/time-off");
  let store: typeof import("@/lib/masseur-availability-store");
  let catalog: typeof import("@/lib/masseur-catalog");
  let walkIn: typeof import("@/lib/create-masseur-booking");
  let route: typeof import("@/app/api/masseur/time-off/route");
  const ids: string[] = [];
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const zone = "Etc/GMT";
  /** Noon UTC, a few days ahead, inside working hours. */
  const base = new Date(Math.floor(Date.now() / DAY) * DAY + 5 * DAY + 12 * 3_600_000);
  const date = base.toISOString().slice(0, 10);
  const hour = (offset: number) => new Date(base.getTime() + offset * 3_600_000);
  const input = { mode: "hours", fromDate: date, fromHour: 12, toHour: 14 } as const;

  async function masseur() {
    const row = await prisma.user.create({
      data: { portal: "masseur", name: "Away", email: `away-${ids.length}-${tag}@test.local`, timezone: zone },
    });
    ids.push(row.id);
    await prisma.availabilitySlot.createMany({
      data: [0, 1, 2].map((offset) => ({ masseurId: row.id, start: hour(offset), end: hour(offset + 1) })),
    });
    return row;
  }
  const save = (masseurId: string, preview = false, data: Parameters<typeof timeOff.saveTimeOff>[0]["input"] = input, id?: string) =>
    timeOff.saveTimeOff({ masseurId, timeZone: zone, input: data, preview, id });
  const slotCount = (masseurId: string) => prisma.availabilitySlot.count({ where: { masseurId } });
  const calendar = (masseurId: string) =>
    store.listMasseurAvailability({ masseurId, timeZone: zone, from: hour(-12), to: hour(12) });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    timeOff = await import("@/lib/time-off");
    store = await import("@/lib/masseur-availability-store");
    catalog = await import("@/lib/masseur-catalog");
    walkIn = await import("@/lib/create-masseur-booking");
    route = await import("@/app/api/masseur/time-off/route");
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.booking.deleteMany({ where: { masseurId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it("hides published hours without deleting them and gives exactly them back", async () => {
    const me = await masseur();
    expect(await save(me.id, true)).toMatchObject({ ok: true, applied: false, hiddenHours: 2, conflicts: [] });
    expect(await prisma.timeOff.count({ where: { masseurId: me.id } })).toBe(0);

    expect(await save(me.id)).toMatchObject({ ok: true, applied: true });
    // Applying the same period again adds nothing.
    expect(await save(me.id)).toMatchObject({ ok: true, applied: true });
    const [period, ...rest] = await prisma.timeOff.findMany({ where: { masseurId: me.id } });
    expect(rest).toEqual([]);

    expect((await calendar(me.id)).slots.map((slot) => slot.start)).toEqual([hour(2).toISOString()]);
    const nearest = await catalog.findNearestFreeSlots([{ id: me.id, timezone: zone, bookingLeadHours: 1 }]);
    expect(nearest.get(me.id)?.toISOString()).toBe(hour(2).toISOString());
    expect(await slotCount(me.id)).toBe(3);
    expect(await store.applyMasseurSlotChanges(me.id, zone, [{ start: hour(0).toISOString(), active: false }]))
      .toMatchObject({ ok: false, error: "time_off" });

    expect(await timeOff.removeTimeOff(me.id, period.id)).toBe(true);
    expect((await calendar(me.id)).slots).toHaveLength(3);
  });

  it("refuses walk-in bookings during time off", async () => {
    const me = await masseur();
    await save(me.id);
    const result = await walkIn.createMasseurBookings({
      masseurId: me.id,
      input: {
        clientName: "Guest",
        clientPhone: "+380501000333",
        note: "",
        massageType: "",
        clientAddress: "",
        servicePlace: "private_office",
        slotStarts: [hour(1).toISOString()],
        slotStart: hour(1).toISOString(),
      },
    });
    expect(result).toMatchObject({ ok: false });
    expect(await prisma.booking.count({ where: { masseurId: me.id } })).toBe(0);
  });

  it("refuses a period over a booking, and allows it once cancelled", async () => {
    const me = await masseur();
    const booking = await prisma.booking.create({
      data: { masseurId: me.id, clientName: "Ann", clientPhone: "+380501000444", slotStart: hour(1) },
    });
    expect(await save(me.id, true)).toMatchObject({ hiddenHours: 1, conflicts: [{ bookingId: booking.id, clientName: "Ann" }] });
    expect(await save(me.id)).toMatchObject({ ok: false, error: "has_bookings" });
    expect(await prisma.timeOff.count({ where: { masseurId: me.id } })).toBe(0);

    await prisma.booking.update({ where: { id: booking.id }, data: { status: "cancelled" } });
    expect(await save(me.id)).toMatchObject({ ok: true });
  });

  it("changes a period, rejects overlaps and leaves other masseurs alone", async () => {
    const me = await masseur();
    const other = await masseur();
    await save(me.id);
    const period = await prisma.timeOff.findFirstOrThrow({ where: { masseurId: me.id } });

    expect(await save(me.id, false, { ...input, fromHour: 13, toHour: 15 })).toMatchObject({ ok: false, error: "period_overlap" });
    expect(await save(me.id, false, { ...input, fromHour: 13, toHour: 15 }, period.id)).toMatchObject({ ok: true });
    expect((await calendar(me.id)).slots.map((slot) => slot.start)).toEqual([hour(0).toISOString()]);
    expect(await save(other.id, false, input, period.id)).toMatchObject({ ok: false, error: "not_found" });
    expect(await timeOff.removeTimeOff(other.id, period.id)).toBe(false);
    expect((await calendar(other.id)).slots).toHaveLength(3);
  });

  it("checks the session and the input on the route", async () => {
    state.masseur = "";
    expect((await route.GET()).status).toBe(401);
    state.masseur = (await masseur()).id;
    const post = (body: unknown) =>
      route.POST(new Request("http://test/api/masseur/time-off", { method: "POST", body: JSON.stringify(body) }));
    expect((await post({ mode: "days", fromDate: "soon" })).status).toBe(400);
    expect((await post({ mode: "days", fromDate: "2020-01-01", toDate: "2020-01-02" })).status).toBe(400);
    expect((await post(input)).status).toBe(200);
    expect((await (await route.GET()).json()).periods).toHaveLength(1);
  });
});
