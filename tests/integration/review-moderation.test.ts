/**
 * #284 — a review report is a complaint, and hiding removes it from the list
 * without freeing the author's three-review cap.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ adminId: "" }));

vi.mock("@/auth/admin", () => ({
  auth: async () =>
    session.adminId
      ? { user: { id: session.adminId, portal: "admin", adminMfaScope: "full" } }
      : null,
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("review moderation (#284)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let createMasseurReview: typeof import("@/lib/reviews/writes").createMasseurReview;
  let ReviewWriteError: typeof import("@/lib/reviews/writes").ReviewWriteError;
  let listMasseurReviews: typeof import("@/lib/reviews/queries").listMasseurReviews;
  let createReviewComplaint: typeof import("@/lib/complaints").createReviewComplaint;
  let patchComplaint: typeof import("@/app/api/admin/complaints/[id]/route").PATCH;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let masseurId = "";
  let authorId = "";
  let reporterId = "";
  let adminId = "";
  let reviewId = "";
  let complaintId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ createMasseurReview, ReviewWriteError } = await import("@/lib/reviews/writes"));
    ({ listMasseurReviews } = await import("@/lib/reviews/queries"));
    ({ createReviewComplaint } = await import("@/lib/complaints"));
    ({ PATCH: patchComplaint } = await import(
      "@/app/api/admin/complaints/[id]/route"
    ));
    const digits = suffix.replace(/\D/g, "").slice(0, 7).padEnd(7, "4");
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `mod-masseur-${suffix}@test.local`,
        phone: `+38067${digits}`,
      }),
    });
    const author = await prisma.user.create({
      data: completeClientData({
        email: `mod-author-${suffix}@test.local`,
        phone: `+38068${digits}`,
        name: "Review Author",
      }),
    });
    const reporter = await prisma.user.create({
      data: completeClientData({
        email: `mod-reporter-${suffix}@test.local`,
        phone: `+38069${digits}`,
        name: "Review Reporter",
      }),
    });
    const admin = await prisma.user.create({
      data: {
        email: `mod-admin-${suffix}@test.local`,
        portal: "admin",
        name: "Review Admin",
      },
    });
    masseurId = masseur.id;
    authorId = author.id;
    reporterId = reporter.id;
    adminId = admin.id;
    const list = await createMasseurReview({
      authorId,
      masseurId,
      stars: 2,
      body: "Too loud",
    });
    reviewId = list.items[0]?.id ?? "";
  });

  afterAll(async () => {
    if (!prisma) return;
    const userIds = [masseurId, authorId, reporterId, adminId].filter(Boolean);
    await prisma.complaint.deleteMany({
      where: { OR: [{ reporterId }, { targetId: authorId }] },
    });
    await prisma.masseurReview.deleteMany({ where: { masseurId } });
    await prisma.inAppNotification.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("rejects the author and a second open report, then hides the review", async () => {
    const self = await createReviewComplaint(prisma, {
      reporterId: authorId,
      reviewId,
      category: "spam",
      body: "mine",
    });
    expect(self).toEqual({ ok: false, error: "self" });

    const wrongCategory = await createReviewComplaint(prisma, {
      reporterId,
      reviewId,
      category: "no_show",
      body: "not a visit",
    });
    expect(wrongCategory).toEqual({ ok: false, error: "invalid_category" });
    expect(await prisma.complaint.count({ where: { reviewId } })).toBe(0);

    const created = await createReviewComplaint(prisma, {
      reporterId,
      reviewId,
      category: "spam",
      body: "<script>alert(1)</script>",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    complaintId = created.id;
    const row = await prisma.complaint.findUnique({ where: { id: complaintId } });
    expect(row?.targetId).toBe(authorId);
    expect(row?.bookingId).toBeNull();
    expect(row?.body).toBe("<script>alert(1)</script>");

    const again = await createReviewComplaint(prisma, {
      reporterId,
      reviewId,
      category: "rude",
      body: "again",
    });
    expect(again).toEqual({ ok: false, error: "already_reported" });

    const visible = await listMasseurReviews(masseurId, {
      timeZone: "Europe/Kyiv",
      viewerId: null,
    });
    expect(visible.items).toHaveLength(1);

    session.adminId = "";
    const guest = await patchComplaint(
      new Request("http://localhost/api/admin/complaints/" + complaintId, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hideReview: true }),
      }),
      { params: Promise.resolve({ id: complaintId }) },
    );
    expect(guest.status).toBe(401);

    session.adminId = adminId;
    const hidden = await patchComplaint(
      new Request("http://localhost/api/admin/complaints/" + complaintId, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hideReview: true }),
      }),
      { params: Promise.resolve({ id: complaintId }) },
    );
    expect(hidden.status).toBe(200);
    expect(
      await listMasseurReviews(masseurId, {
        timeZone: "Europe/Kyiv",
        viewerId: null,
      }),
    ).toMatchObject({ summary: null, items: [] });

    await createMasseurReview({
      authorId,
      masseurId,
      stars: 5,
      body: "Second",
    });
    await createMasseurReview({
      authorId,
      masseurId,
      stars: 4,
      body: "Third",
    });
    await expect(
      createMasseurReview({
        authorId,
        masseurId,
        stars: 3,
        body: "Fourth",
      }),
    ).rejects.toBeInstanceOf(ReviewWriteError);

    const afterCap = await listMasseurReviews(masseurId, {
      timeZone: "Europe/Kyiv",
      viewerId: null,
    });
    expect(afterCap.items.map((item) => item.body).sort()).toEqual([
      "Second",
      "Third",
    ]);
    expect(afterCap.summary?.count).toBe(2);
  });
});
