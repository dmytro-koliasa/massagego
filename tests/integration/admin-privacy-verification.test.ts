import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData } from "./fixtures";
const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
const actor = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/admin-session.server", () => ({ requireAdmin: async () => ({ ok: true, userId: actor.id }) }));
describe.skipIf(!url)("administrator privacy verification", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let deliveries: typeof import("@/app/api/admin/privacy/deliveries/route");
  let uploads: typeof import("@/app/api/admin/privacy/uploads/route");
  let reviews: typeof import("@/app/api/admin/privacy/reviews/route");
  let retention: typeof import("@/app/api/admin/privacy/retention/route");
  let clientId = "";
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    deliveries = await import("@/app/api/admin/privacy/deliveries/route");
    uploads = await import("@/app/api/admin/privacy/uploads/route");
    reviews = await import("@/app/api/admin/privacy/reviews/route");
    retention = await import("@/app/api/admin/privacy/retention/route");
    const suffix = `${Date.now()}`;
    actor.id = (await prisma.user.create({ data: completeClientData({ email: `privacy-admin-${suffix}@test.local`, portal: "admin" }) })).id;
    clientId = (await prisma.user.create({ data: completeClientData({ email: `privacy-review-${suffix}@test.local` }) })).id;
  });
  afterAll(async () => {
    await prisma.accountFileDeletionTask.deleteMany({ where: { ownerId: clientId } });
    await prisma.accountUploadAttempt.deleteMany({ where: { userId: clientId } });
    await prisma.adminAuditLog.deleteMany({ where: { actorUserId: actor.id } });
    await prisma.user.deleteMany({ where: { id: { in: [clientId, actor.id] } } });
    await prisma.$disconnect();
  });
  it("lists and resolves uncertain deliveries without exposing message contents", async () => {
    const row = await prisma.notificationOutbox.create({ data: { userId: clientId, status: "uncertain", eventType: "booking_created", payloadJson: "private-content", lastError: "private-error" } });
    const list = await deliveries.GET();
    const body = await list.text();
    expect(body).toContain(row.id);
    expect(body).not.toMatch(/private-content|private-error/);
    const result = await deliveries.PATCH(new Request("http://test", { method: "PATCH", body: JSON.stringify({ id: row.id, decision: "sent", source: "provider_dashboard" }) }));
    expect(result.status).toBe(200);
    expect((await prisma.notificationOutbox.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("sent");
    const audit = await prisma.adminAuditLog.findFirstOrThrow({ where: { actorUserId: actor.id, action: "privacy.delivery_verified" } });
    expect(audit.metaJson).not.toMatch(/private-content|private-error/);
  });
  it("retains reviews of deleted practitioners until verified and never deletes an open complaint", async () => {
    const masseur = await prisma.user.create({ data: completeClientData({ email: `deleted-review-${Date.now()}@test.local`, portal: "masseur", deletedAt: new Date() }) });
    try {
      const review = await prisma.masseurReview.create({ data: { masseurId: masseur.id, authorId: clientId, authorName: "Example", stars: 5, body: "protected", listedAt: new Date() } });
      const complaint = await prisma.complaint.create({ data: { reporterId: actor.id, targetId: clientId, reviewId: review.id, category: "spam", body: "evidence" } });
      const request = () => new Request("http://test", { method: "DELETE", body: JSON.stringify({ id: review.id, verifiedNoHold: true }) });
      expect((await reviews.DELETE(request())).status).toBe(409);
      expect(await prisma.masseurReview.findUnique({ where: { id: review.id } })).not.toBeNull();
      await prisma.complaint.update({ where: { id: complaint.id }, data: { status: "resolved", resolvedAt: new Date() } });
      expect((await reviews.DELETE(request())).status).toBe(200);
      expect(await prisma.masseurReview.findUnique({ where: { id: review.id } })).toBeNull();
      await prisma.complaint.delete({ where: { id: complaint.id } });
    } finally { await prisma.user.delete({ where: { id: masseur.id } }); }
  });
  it("refuses retention deletion while a known booking hold remains", async () => {
    const masseur = await prisma.user.create({ data: completeClientData({ email: `hold-owner-${Date.now()}@test.local`, portal: "masseur", deletedAt: new Date() }) });
    const booking = await prisma.booking.create({ data: { masseurId: masseur.id, clientUserId: clientId, clientName: "Test", clientPhone: "", hasRetentionHold: true } });
    const complaint = await prisma.complaint.create({ data: { reporterId: clientId, targetId: masseur.id, bookingId: booking.id, category: "other", body: "", status: "resolved", resolvedAt: new Date("2020-01-01T00:00:00Z") } });
    const request = () => new Request("http://test", { method: "DELETE", body: JSON.stringify({ kind: "complaint", id: complaint.id, verifiedNoHold: true }) });
    try {
      expect((await retention.DELETE(request())).status).toBe(409);
      await prisma.booking.update({ where: { id: booking.id }, data: { hasRetentionHold: false } });
      expect((await retention.DELETE(request())).status).toBe(200);
      expect(await prisma.adminAuditLog.count({ where: { actorUserId: actor.id, action: "privacy.retention_record_deleted" } })).toBeGreaterThan(0);
    } finally {
      await prisma.complaint.deleteMany({ where: { id: complaint.id } });
      await prisma.booking.delete({ where: { id: booking.id } });
      await prisma.user.delete({ where: { id: masseur.id } });
    }
  });
  it("finds complaint audits when the deleted user was the reporter", async () => {
    const reporter = await prisma.user.create({ data: completeClientData({ email: `deleted-reporter-${Date.now()}@test.local`, phone: null, deletedAt: new Date() }) });
    const complaint = await prisma.complaint.create({ data: { reporterId: reporter.id, targetId: clientId, category: "other", body: "", status: "resolved", resolvedAt: new Date("2020-01-01T00:00:00Z") } });
    const audit = await prisma.adminAuditLog.create({ data: { actorUserId: actor.id, targetUserId: clientId, action: "complaint.resolved", metaJson: JSON.stringify({ complaintId: complaint.id }), createdAt: new Date("2020-01-02T00:00:00Z") } });
    try {
      const body = await (await retention.GET()).text();
      expect(body).toContain(audit.id);
      const response = await retention.DELETE(new Request("http://test", { method: "DELETE", body: JSON.stringify({ kind: "audit", id: audit.id, verifiedNoHold: true }) }));
      expect(response.status).toBe(200);
    } finally {
      await prisma.adminAuditLog.deleteMany({ where: { id: audit.id } });
      await prisma.complaint.delete({ where: { id: complaint.id } });
      await prisma.user.delete({ where: { id: reporter.id } });
    }
  });
  it("queues a verified orphan upload without trusting a path from the request", async () => {
    const row = await prisma.accountUploadAttempt.create({ data: { userId: clientId, folder: "clients", filename: `${clientId}-0123456789abcdef.jpg`, storage: "local", status: "uncertain" } });
    const result = await uploads.PATCH(new Request("http://test", { method: "PATCH", body: JSON.stringify({ id: row.id, verifiedStopped: true }) }));
    expect(result.status).toBe(200);
    expect(await prisma.accountUploadAttempt.findUnique({ where: { id: row.id } })).toBeNull();
    const task = await prisma.accountFileDeletionTask.findFirstOrThrow({ where: { ownerId: clientId } });
    expect(task.url).toBe(`/api/uploads/clients/${row.filename}`);
  });
});
