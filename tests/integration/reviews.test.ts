/**
 * #284 — a client can leave three reviews, a guest cannot, and deletion keeps the text.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (TEST_DATABASE_URL) {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

const session = vi.hoisted(() => ({ clientId: "" }));

vi.mock("@/auth/client", () => ({
  auth: async () =>
    session.clientId
      ? { user: { id: session.clientId, portal: "client" } }
      : null,
}));

const describeDb = TEST_DATABASE_URL ? describe : describe.skip;

describeDb("masseur reviews (#284)", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let createMasseurReview: typeof import("@/lib/reviews/writes").createMasseurReview;
  let updateMasseurReview: typeof import("@/lib/reviews/writes").updateMasseurReview;
  let createMasseurReply: typeof import("@/lib/reviews/writes").createMasseurReply;
  let ReviewWriteError: typeof import("@/lib/reviews/writes").ReviewWriteError;
  let listMasseurReviews: typeof import("@/lib/reviews/queries").listMasseurReviews;
  let postReview: typeof import("@/app/api/client/reviews/route").POST;
  let deleteOwnAccount: typeof import("@/lib/account-deletion").deleteOwnAccount;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let masseurId = "";
  let clientId = "";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({
      createMasseurReview,
      updateMasseurReview,
      createMasseurReply,
      ReviewWriteError,
    } = await import("@/lib/reviews/writes"));
    ({ listMasseurReviews } = await import("@/lib/reviews/queries"));
    ({ POST: postReview } = await import("@/app/api/client/reviews/route"));
    ({ deleteOwnAccount } = await import("@/lib/account-deletion"));
    const masseur = await prisma.user.create({
      data: completeMasseurData({
        email: `rev-m-${suffix}@test.local`,
        phone: "+380501110001",
        preferredLocale: "en",
        timezone: "Europe/Kyiv",
      }),
    });
    const client = await prisma.user.create({
      data: completeClientData({
        email: `rev-c-${suffix}@test.local`,
        phone: "+380501110002",
        name: "Review Client",
        nameEn: "Review Client",
        preferredLocale: "en",
      }),
    });
    masseurId = masseur.id;
    clientId = client.id;
    session.clientId = "";
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.masseurReview.deleteMany({
      where: { OR: [{ masseurId }, { authorId: clientId }] },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [masseurId, clientId] } },
    });
    await prisma.$disconnect();
  });

  it("rejects a guest and stores the fourth review as an error", async () => {
    const guest = await postReview(
      new Request("http://test/api/client/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masseurId, stars: 5, body: "<script>alert(1)</script>" }),
      }),
    );
    expect(guest.status).toBe(401);
    expect(await prisma.masseurReview.count({ where: { masseurId } })).toBe(0);

    session.clientId = clientId;
    const first = await createMasseurReview({
      authorId: clientId,
      masseurId,
      stars: 5,
      body: "<script>alert(1)</script>",
    });
    const second = await createMasseurReview({
      authorId: clientId,
      masseurId,
      stars: 4,
      body: "second",
    });
    await createMasseurReview({
      authorId: clientId,
      masseurId,
      stars: 3,
      body: "",
    });
    await expect(
      createMasseurReview({
        authorId: clientId,
        masseurId,
        stars: 1,
        body: "fourth",
      }),
    ).rejects.toBeInstanceOf(ReviewWriteError);

    const stored = await prisma.masseurReview.findFirst({
      where: { id: first.items[0]?.id },
      select: { body: true, authorName: true },
    });
    expect(stored?.body).toBe("<script>alert(1)</script>");
    expect(stored?.authorName).toBe("Review Client");
    expect(stored?.authorName).not.toContain("@");

    const edited = await updateMasseurReview({
      authorId: clientId,
      reviewId: first.items[0].id,
      stars: 5,
      body: "<script>alert(1)</script>",
    });
    expect(edited.items[0]?.id).toBe(first.items[0].id);
    expect(edited.items[0]?.editedAt).not.toBeNull();
    expect(second.items[0]?.id).not.toBe(edited.items[0]?.id);

    const notices = await prisma.inAppNotification.count({
      where: { userId: masseurId, eventType: "review_received" },
    });
    expect(notices).toBe(3);

    const withReply = await createMasseurReply({
      masseurId,
      reviewId: first.items[0].id,
      body: "Thank you",
    });
    expect(withReply.items.find((item) => item.id === first.items[0].id)?.reply?.body).toBe(
      "Thank you",
    );
    await expect(
      createMasseurReply({
        masseurId,
        reviewId: first.items[0].id,
        body: "Again",
      }),
    ).rejects.toMatchObject({ code: "reply_exists" });
    expect(
      await prisma.inAppNotification.count({
        where: { userId: masseurId, eventType: "review_received" },
      }),
    ).toBe(3);

    const listed = await listMasseurReviews(masseurId, {
      timeZone: "Europe/Kyiv",
      viewerId: null,
    });
    expect(JSON.stringify(listed)).not.toContain(clientId);
    expect(JSON.stringify(listed)).not.toContain("@test.local");

    const removed = await deleteOwnAccount({ userId: clientId, portal: "client" });
    expect(removed).toEqual({ ok: true });
    const after = await prisma.masseurReview.findFirst({
      where: { id: first.items[0].id },
      select: { authorName: true, body: true },
    });
    expect(after?.authorName).toBe("deleted_user");
    expect(after?.body).toBe("<script>alert(1)</script>");
  });
});
