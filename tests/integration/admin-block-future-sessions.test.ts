import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const dbUrl = process.env.TEST_DATABASE_URL;
if (dbUrl) process.env.DATABASE_URL = dbUrl;
const session = vi.hoisted(() => ({ adminId: "" }));
vi.mock("@/auth/admin", () => ({ auth: async () => session.adminId ? { user: { id: session.adminId, portal: "admin", adminMfaScope: "full" } } : null }));

const describeDb = dbUrl ? describe : describe.skip;
describeDb("admin block and future sessions", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let block: typeof import("@/app/api/admin/users/[id]/block/route").POST;
  let preview: typeof import("@/app/api/admin/users/[id]/block/route").GET;
  let list: typeof import("@/app/api/admin/block-followups/route").GET;
  let update: typeof import("@/app/api/admin/block-followups/route").PATCH;
  const ids: string[] = [];
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  async function user(portal: "admin" | "client" | "masseur", verified = false) {
    const result = await prisma.user.create({ data: { portal, email: `${portal}-${ids.length}-${tag}@test.local`, name: `Test ${portal}`, ...(verified ? { emailVerified: new Date() } : {}) } });
    ids.push(result.id); return result;
  }
  function context(id: string) { return { params: Promise.resolve({ id }) }; }
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ POST: block, GET: preview } = await import("@/app/api/admin/users/[id]/block/route"));
    ({ GET: list, PATCH: update } = await import("@/app/api/admin/block-followups/route"));
    session.adminId = (await user("admin")).id;
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.adminAuditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });
  it("cancels future registered and manual bookings on masseur block, but not started sessions", async () => {
    const masseur = await user("masseur"); const client = await user("client", true);
    const future = new Date(Date.now() + 86_400_000);
    const registered = await prisma.booking.create({ data: { masseurId: masseur.id, clientUserId: client.id, clientName: "Registered", clientPhone: "000", slotStart: future } });
    const manual = await prisma.booking.create({ data: { masseurId: masseur.id, clientName: "Manual", clientPhone: "123", slotStart: new Date(future.getTime() + 3_600_000) } });
    const started = await prisma.booking.create({ data: { masseurId: masseur.id, clientName: "Started", clientPhone: "000", slotStart: new Date(Date.now() - 7_200_000) } });
    const response = await preview(new Request("http://test"), context(masseur.id));
    expect(await response.json()).toMatchObject({ count: 2, manualCount: 1 });
    expect((await block(new Request("http://test", { method: "POST" }), context(masseur.id))).status).toBe(200);
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: registered.id } })).toMatchObject({ status: "cancelled", cancelledBy: null });
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: manual.id } })).toMatchObject({ status: "cancelled", cancelledBy: null });
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: started.id } })).toMatchObject({ status: "confirmed" });
    expect(await prisma.blockCancellationFollowUp.findUniqueOrThrow({ where: { bookingId: manual.id } })).toMatchObject({ status: "needs_contact", contactPortal: "client" });
    expect(await prisma.notificationOutbox.count({ where: { bookingId: registered.id, userId: client.id, eventType: "booking_cancelled_for_client" } })).toBe(1);
    expect(await prisma.notificationOutbox.count({ where: { bookingId: registered.id, userId: masseur.id } })).toBe(0);
    await block(new Request("http://test", { method: "POST" }), context(masseur.id));
    expect(await prisma.notificationOutbox.count({ where: { bookingId: registered.id } })).toBe(1);
    const contacts = await (await list()).json();
    expect(contacts.rows).toEqual(expect.arrayContaining([expect.objectContaining({ bookingId: manual.id, name: "Manual", phone: "123" })]));
    expect((await update(new Request("http://test", { method: "PATCH", body: JSON.stringify({ bookingId: manual.id, status: "contact_failed" }) }))).status).toBe(200);
    expect(await prisma.blockCancellationFollowUp.findUniqueOrThrow({ where: { bookingId: manual.id } })).toMatchObject({ status: "contact_failed", lastActorUserId: session.adminId });
    session.adminId = "";
    expect((await list()).status).toBe(401);
    session.adminId = ids[0];
  });
  it("cancels client sessions, queues a neutral notice, and frees the slot", async () => {
    const masseur = await user("masseur", true); const client = await user("client");
    const slot = new Date(Date.now() + 172_800_000);
    const booking = await prisma.booking.create({ data: { masseurId: masseur.id, clientUserId: client.id, clientName: "Client", clientPhone: "000", slotStart: slot } });
    expect((await block(new Request("http://test", { method: "POST" }), context(client.id))).status).toBe(200);
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({ status: "cancelled", cancelledBy: null });
    expect(await prisma.availabilitySlot.findUnique({ where: { masseurId_start: { masseurId: masseur.id, start: slot } } })).not.toBeNull();
    expect(await prisma.notificationOutbox.count({ where: { bookingId: booking.id, userId: masseur.id, eventType: "booking_cancelled_for_masseur" } })).toBe(1);
  });
  it("retains an unresolved contact until its deadline, then allows normal cleanup", async () => {
    const masseur = await user("masseur");
    const now = new Date();
    const deadline = new Date(now.getTime() + 86_400_000);
    const booking = await prisma.booking.create({ data: { masseurId: masseur.id, clientName: "Manual", clientPhone: "123", slotStart: deadline, status: "cancelled", cancelledAt: new Date(now.getTime() - 8 * 86_400_000), blockCancellationFollowUp: { create: { contactPortal: "client", deadline } } } });
    const { processBookingCleanup } = await import("@/lib/booking-cleanup");
    await processBookingCleanup({ now, limit: 500 });
    expect(await prisma.booking.findUnique({ where: { id: booking.id } })).not.toBeNull();
    await processBookingCleanup({ now: new Date(deadline.getTime() + 1000), limit: 500 });
    expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toBeNull();
  });
  it("includes a booking that commits concurrently before the block", async () => {
    const masseur = await user("masseur"); const client = await user("client");
    const { lockNotificationPrivacy } = await import("@/lib/notifications/privacy-barrier");
    const { lockClientBookings, lockMasseurBookings } = await import("@/lib/booking-conflict");
    let announce!: () => void; let release!: () => void;
    const locked = new Promise<void>(resolve => { announce = resolve; });
    const proceed = new Promise<void>(resolve => { release = resolve; });
    const create = prisma.$transaction(async tx => {
      await lockNotificationPrivacy(tx); await lockClientBookings(tx, client.id); await lockMasseurBookings(tx, masseur.id);
      announce(); await proceed;
      return tx.booking.create({ data: { masseurId: masseur.id, clientUserId: client.id, clientName: "Concurrent", clientPhone: "000", slotStart: new Date(Date.now() + 86_400_000) } });
    });
    await locked;
    const blocking = block(new Request("http://test", { method: "POST" }), context(client.id));
    release();
    const [created, result] = await Promise.all([create, blocking]);
    expect(result.status).toBe(200);
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({ status: "cancelled", cancelledBy: null });
  });
  it("does not deadlock with a manual booking created while the block waits", async () => {
    const masseur = await user("masseur");
    const { lockMasseurBookings } = await import("@/lib/booking-conflict");
    let announce!: () => void; let release!: () => void;
    const locked = new Promise<void>(resolve => { announce = resolve; });
    const proceed = new Promise<void>(resolve => { release = resolve; });
    const create = prisma.$transaction(async tx => {
      await lockMasseurBookings(tx, masseur.id);
      announce(); await proceed;
      return tx.booking.create({ data: { masseurId: masseur.id, clientName: "Manual", clientPhone: "123", slotStart: new Date(Date.now() + 86_400_000) } });
    });
    await locked;
    const blocking = block(new Request("http://test", { method: "POST" }), context(masseur.id));
    await new Promise(resolve => setTimeout(resolve, 500));
    release();
    const [created, result] = await Promise.all([create, blocking]);
    expect(result.status).toBe(200);
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: created.id } })).toMatchObject({ status: "cancelled" });
  });
});
