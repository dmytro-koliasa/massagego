/**
 * #386 — free-time subscriptions: save, limits, ownership, the cron check, quiet cases.
 */
import { DateTime } from "luxon";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeClientData, completeMasseurData, slotInsideBookingWindow } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) process.env.DATABASE_URL = TEST_DATABASE_URL;
const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("free-time subscriptions (#386)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let ft: typeof import("@/lib/free-time-subscriptions.server");

  const tag = `${Date.now()}`;
  const userIds: string[] = [];
  const masseurIds: string[] = [];
  let clientA = "";
  let clientB = "";
  let counter = 0;

  const digits = () => String(Math.floor(Math.random() * 1e8)).padStart(8, "0");

  async function createMasseur(extra: Record<string, unknown> = {}) {
    counter += 1;
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `ft-m${counter}-${tag}@test.local`,
        phone: `+3805${digits()}`,
        slug: `ft-m${counter}-${tag}`,
        name: `FT Masseur ${counter}`,
        cityPlaceId: `ft-${tag}`,
        ...extra,
      }),
    });
    userIds.push(masseur.id);
    masseurIds.push(masseur.id);
    // A listed masseur has published hours.
    await slot(masseur.id, slotInsideBookingWindow(5, 10));
    return masseur.id;
  }

  async function createClient(extra: Record<string, unknown> = {}) {
    counter += 1;
    const client = await prisma.user.create({
      data: completeClientData({
        email: `ft-c${counter}-${tag}@test.local`,
        phone: `+3807${digits()}`,
        cityPlaceId: `ft-${tag}`,
        ...extra,
      }),
    });
    userIds.push(client.id);
    return client.id;
  }

  const day = (offset: number) => DateTime.now().setZone("Europe/Kyiv").plus({ days: offset }).toISODate()!;
  const input = (masseurId: string, over: Record<string, unknown> = {}) => ({
    masseurId,
    dateFrom: day(1),
    dateTo: day(30),
    fromHour: 0,
    toHour: 24,
    homeVisit: false,
    ...over,
  });

  async function slot(masseurId: string, start: Date) {
    return prisma.availabilitySlot.create({
      data: { masseurId, start, end: new Date(start.getTime() + 3_600_000) },
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ft = await import("@/lib/free-time-subscriptions.server");
    clientA = await createClient();
    clientB = await createClient();
  });

  afterAll(async () => {
    await prisma.notificationOutbox.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.inAppNotification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.booking.deleteMany({ where: { masseurId: { in: masseurIds } } });
    await prisma.availabilitySlot.deleteMany({ where: { masseurId: { in: masseurIds } } });
    await prisma.freeTimeSubscription.deleteMany({ where: { clientUserId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("keeps one subscription per client and masseur and updates it", async () => {
    const m = await createMasseur();
    const first = await ft.saveFreeTimeSubscription({ clientUserId: clientA, input: input(m) });
    const second = await ft.saveFreeTimeSubscription({
      clientUserId: clientA,
      input: input(m, { fromHour: 10, toHour: 12 }),
    });
    expect(second.id).toBe(first.id);
    expect(second).toMatchObject({ fromHour: 10, toHour: 12 });
    expect(await prisma.freeTimeSubscription.count({ where: { clientUserId: clientA, masseurUserId: m } })).toBe(1);
  });

  it("limits a client to 10 active subscriptions", async () => {
    const client = await createClient();
    for (let i = 0; i < 10; i += 1) {
      await ft.saveFreeTimeSubscription({ clientUserId: client, input: input(await createMasseur()) });
    }
    await expect(
      ft.saveFreeTimeSubscription({ clientUserId: client, input: input(await createMasseur()) }),
    ).rejects.toMatchObject({ code: "limit_reached" });
    // Updating an existing one still works at the limit.
    const [one] = await ft.listFreeTimeSubscriptions(client);
    await expect(
      ft.saveFreeTimeSubscription({ clientUserId: client, input: input(one.masseurId, { toHour: 20 }) }),
    ).resolves.toMatchObject({ toHour: 20 });
  });

  it("refuses unlisted masseurs, bad dates and home visits that are not offered", async () => {
    const hidden = await createMasseur({ emailVerified: null });
    await expect(ft.saveFreeTimeSubscription({ clientUserId: clientA, input: input(hidden) })).rejects.toMatchObject({
      code: "not_found",
    });
    const m = await createMasseur();
    await expect(
      ft.saveFreeTimeSubscription({ clientUserId: clientA, input: input(m, { dateTo: day(400) }) }),
    ).rejects.toMatchObject({ code: "invalid_dates" });
    await expect(
      ft.saveFreeTimeSubscription({ clientUserId: clientA, input: input(m, { dateFrom: day(-5), dateTo: day(-2) }) }),
    ).rejects.toMatchObject({ code: "invalid_dates" });
    await expect(
      ft.saveFreeTimeSubscription({ clientUserId: clientA, input: input(m, { homeVisit: true }) }),
    ).rejects.toMatchObject({ code: "home_visit_unavailable" });
  });

  it("switches off only the own subscription", async () => {
    const m = await createMasseur();
    const sub = await ft.saveFreeTimeSubscription({ clientUserId: clientA, input: input(m) });
    await expect(ft.switchOffFreeTimeSubscription({ clientUserId: clientB, id: sub.id })).rejects.toMatchObject({
      code: "not_found",
    });
    await ft.switchOffFreeTimeSubscription({ clientUserId: clientA, id: sub.id });
    expect((await ft.listFreeTimeSubscriptions(clientA, { masseurId: m })).length).toBe(0);
  });

  it("notices a freed hour once, and nothing on a repeat run", async () => {
    const m = await createMasseur();
    const client = await createClient();
    const start = slotInsideBookingWindow(10, 10);
    await slot(m, start);
    const booking = await prisma.booking.create({
      data: {
        clientUserId: clientA,
        masseurId: m,
        clientName: "x",
        clientPhone: "+380501111111",
        slotStart: start,
        status: "confirmed",
      },
    });
    const sub = await ft.saveFreeTimeSubscription({ clientUserId: client, input: input(m) });
    // First check: only a baseline.
    await ft.processFreeTimeSubscriptions({ limit: 200 });
    expect(await prisma.inAppNotification.count({ where: { userId: client } })).toBe(0);

    await prisma.booking.update({ where: { id: booking.id }, data: { status: "cancelled" } });
    const result = await ft.processFreeTimeSubscriptions({ limit: 200 });
    expect(result.notified).toBeGreaterThanOrEqual(1);
    const inbox = await prisma.inAppNotification.findMany({ where: { userId: client } });
    expect(inbox).toHaveLength(1);
    expect(inbox[0].href).toMatch(new RegExp(`^/client/masseur/ft-m\\d+-${tag}\\?week=\\d{4}-\\d{2}-\\d{2}$`));
    expect(inbox[0].bookingId).toBeNull();
    const outbox = await prisma.notificationOutbox.findMany({ where: { userId: client } });
    expect(outbox.map((row) => row.channel).sort()).toEqual(["email", "telegram"]);
    expect(JSON.stringify(outbox)).not.toContain("+380");

    await ft.processFreeTimeSubscriptions({ limit: 200 });
    expect(await prisma.inAppNotification.count({ where: { userId: client } })).toBe(1);
    expect(sub.id).toBeTruthy();
  });

  it("is quiet outside the conditions, when switched off or when a hidden masseur", async () => {
    const m = await createMasseur();
    const outside = await createClient();
    const off = await createClient();
    const gone = await createClient();
    await ft.saveFreeTimeSubscription({ clientUserId: outside, input: input(m, { fromHour: 0, toHour: 1 }) });
    const offSub = await ft.saveFreeTimeSubscription({ clientUserId: off, input: input(m) });
    await ft.saveFreeTimeSubscription({ clientUserId: gone, input: input(m) });
    await ft.processFreeTimeSubscriptions({ limit: 200 }); // baselines
    await ft.switchOffFreeTimeSubscription({ clientUserId: off, id: offSub.id });
    await prisma.user.update({ where: { id: m }, data: { emailVerified: null } });
    await slot(m, slotInsideBookingWindow(11, 10));
    await ft.processFreeTimeSubscriptions({ limit: 200 });
    for (const id of [outside, off, gone]) {
      expect(await prisma.inAppNotification.count({ where: { userId: id } })).toBe(0);
    }
    const stopped = await prisma.freeTimeSubscription.findFirstOrThrow({ where: { clientUserId: gone } });
    expect(stopped.status).toBe("inactive");
  });

  it("removes notices that name a masseur who deletes the account", async () => {
    const m = await createMasseur();
    const client = await createClient();
    const slug = (await prisma.user.findUniqueOrThrow({ where: { id: m }, select: { slug: true } })).slug!;
    const href = `/client/masseur/${slug}?week=2027-01-10`;
    await prisma.inAppNotification.create({
      data: { userId: client, eventType: "free_time_available", title: "Free time with Name", body: "x", href, deliveryKey: `ft-del-${tag}` },
    });
    await prisma.notificationOutbox.create({
      data: { userId: client, eventType: "free_time_available", channel: "email", status: "dead", payloadJson: JSON.stringify({ appPath: href }), deliveryKey: `ft-del-o-${tag}` },
    });
    const { deleteOwnAccount } = await import("@/lib/account-deletion");
    const deleted = await deleteOwnAccount({ userId: m, portal: "masseur" });
    expect(deleted, JSON.stringify(deleted)).toMatchObject({ ok: true });
    expect(await prisma.inAppNotification.count({ where: { userId: client } })).toBe(0);
    expect(await prisma.notificationOutbox.count({ where: { userId: client } })).toBe(0);
  });

  it("deletes subscriptions with the account and cleans old finished ones", async () => {
    const m = await createMasseur();
    const client = await createClient();
    await ft.saveFreeTimeSubscription({ clientUserId: client, input: input(m) });
    const { deleteOwnAccount } = await import("@/lib/account-deletion");
    const deleted = await deleteOwnAccount({ userId: client, portal: "client" });
    expect(deleted, JSON.stringify(deleted)).toMatchObject({ ok: true });
    expect(await prisma.freeTimeSubscription.count({ where: { clientUserId: client } })).toBe(0);

    const m2 = await createMasseur();
    const sub = await ft.saveFreeTimeSubscription({ clientUserId: clientB, input: input(m2) });
    await prisma.freeTimeSubscription.update({
      where: { id: sub.id },
      data: { status: "expired", expiresAt: new Date(Date.now() - 40 * 86_400_000) },
    });
    await ft.cleanupFreeTimeSubscriptions();
    expect(await prisma.freeTimeSubscription.count({ where: { id: sub.id } })).toBe(0);
  });
});
