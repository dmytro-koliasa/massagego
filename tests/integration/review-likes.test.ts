/**
 * #293 — likes on reviews and replies; author cannot like own text.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({
  userId: "",
  portal: "client" as "client" | "masseur",
}));

vi.mock("@/lib/portal-session.server", () => ({
  requirePortalUser: async () =>
    session.userId
      ? { ok: true as const, userId: session.userId, portal: session.portal }
      : {
          ok: false as const,
          response: Response.json({ error: "unauthorized" }, { status: 401 }),
        },
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("review likes (#293)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let createMasseurReview: typeof import("@/lib/reviews/writes").createMasseurReview;
  let createMasseurReply: typeof import("@/lib/reviews/writes").createMasseurReply;
  let listMasseurReviews: typeof import("@/lib/reviews/queries").listMasseurReviews;
  let postLike: typeof import("@/app/api/reviews/like/route").POST;
  let deleteOwnAccount: typeof import("@/lib/account-deletion").deleteOwnAccount;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let masseurId = "";
  let authorId = "";
  let likerId = "";
  let reviewId = "";
  let replyId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ createMasseurReview, createMasseurReply } = await import(
      "@/lib/reviews/writes"
    ));
    ({ listMasseurReviews } = await import("@/lib/reviews/queries"));
    ({ POST: postLike } = await import("@/app/api/reviews/like/route"));
    ({ deleteOwnAccount } = await import("@/lib/account-deletion"));

    const phoneBase = `+38050${String(Date.now()).slice(-8)}`;
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `like-masseur-${suffix}@test.local`,
        phone: `${phoneBase}1`,
      }),
    });
    const author = await prisma.user.create({
      data: completeClientData({
        email: `like-author-${suffix}@test.local`,
        phone: `${phoneBase}2`,
        name: "Like Author",
      }),
    });
    const liker = await prisma.user.create({
      data: completeClientData({
        email: `like-client-${suffix}@test.local`,
        phone: `${phoneBase}3`,
        name: "Like Client",
      }),
    });
    masseurId = masseur.id;
    authorId = author.id;
    likerId = liker.id;

    const list = await createMasseurReview({
      authorId,
      masseurId,
      stars: 5,
      body: "Great",
    });
    reviewId = list.items[0]?.id ?? "";
    await createMasseurReply({
      masseurId,
      reviewId,
      body: "Thanks",
    });
    const withReply = await listMasseurReviews(masseurId, {
      timeZone: "Europe/Kyiv",
      viewerId: null,
    });
    replyId = withReply.items[0]?.reply?.id ?? "";
  }, 60_000);

  afterAll(async () => {
    if (!prisma) return;
    const ids = [masseurId, authorId, likerId].filter(Boolean);
    await prisma.masseurReviewLike.deleteMany({
      where: { OR: [{ userId: { in: ids } }, { reviewId }] },
    });
    await prisma.masseurReviewReplyLike.deleteMany({
      where: { OR: [{ userId: { in: ids } }, { replyId }] },
    });
    await prisma.masseurReview.deleteMany({ where: { masseurId } });
    await prisma.inAppNotification.deleteMany({
      where: { userId: { in: ids } },
    });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  });

  function likeRequest(kind: "review" | "reply", id: string) {
    return new Request("http://localhost/api/reviews/like", {
      method: "POST",
      headers: { "content-type": "application/json", "x-portal": "client" },
      body: JSON.stringify({ kind, id }),
    });
  }

  it("rejects guests and authors, toggles for others, and drops likes on account delete", async () => {
    session.userId = "";
    const guest = await postLike(likeRequest("review", reviewId));
    expect(guest.status).toBe(401);

    session.userId = authorId;
    session.portal = "client";
    const own = await postLike(likeRequest("review", reviewId));
    expect(own.status).toBe(403);
    expect(await prisma.masseurReviewLike.count({ where: { reviewId } })).toBe(0);

    session.userId = masseurId;
    session.portal = "masseur";
    const ownReply = await postLike(likeRequest("reply", replyId));
    expect(ownReply.status).toBe(403);

    session.userId = likerId;
    session.portal = "client";
    const liked = await postLike(likeRequest("review", reviewId));
    expect(liked.status).toBe(200);
    await expect(liked.json()).resolves.toEqual({
      likeCount: 1,
      likedByMe: true,
    });

    const listed = await listMasseurReviews(masseurId, {
      timeZone: "Europe/Kyiv",
      viewerId: likerId,
    });
    expect(listed.items[0]?.likeCount).toBe(1);
    expect(listed.items[0]?.likedByMe).toBe(true);

    const unliked = await postLike(likeRequest("review", reviewId));
    expect(unliked.status).toBe(200);
    await expect(unliked.json()).resolves.toEqual({
      likeCount: 0,
      likedByMe: false,
    });

    await postLike(likeRequest("review", reviewId));
    await postLike(likeRequest("reply", replyId));
    expect(await prisma.masseurReviewLike.count({ where: { reviewId } })).toBe(1);
    expect(await prisma.masseurReviewReplyLike.count({ where: { replyId } })).toBe(
      1,
    );

    const deleted = await deleteOwnAccount({
      userId: likerId,
      portal: "client",
    });
    expect(deleted).toEqual({ ok: true, fileCleanupPending: false });
    expect(await prisma.masseurReviewLike.count({ where: { reviewId } })).toBe(0);
    expect(await prisma.masseurReviewReplyLike.count({ where: { replyId } })).toBe(
      0,
    );
  });
});
