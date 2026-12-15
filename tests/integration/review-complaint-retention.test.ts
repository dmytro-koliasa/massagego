import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeClientData, completeMasseurData } from "./fixtures";
const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
describe.skipIf(!url)("review evidence retention", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let writes: typeof import("@/lib/reviews/writes");
  let complaint: typeof import("@/lib/complaints").createReviewComplaint;
  let clientId = "", masseurId = "";
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    writes = await import("@/lib/reviews/writes");
    ({ createReviewComplaint: complaint } = await import("@/lib/complaints"));
    const suffix = `${Date.now()}`;
    clientId = (await prisma.user.create({ data: completeClientData({ email: `evidence-client-${suffix}@test.local` }) })).id;
    masseurId = (await prisma.user.create({ data: completeMasseurData({ email: `evidence-masseur-${suffix}@test.local` }) })).id;
  });
  afterAll(async () => {
    await prisma.complaint.deleteMany({ where: { reporterId: masseurId } });
    await prisma.masseurReview.deleteMany({ where: { authorId: clientId } });
    await prisma.user.deleteMany({ where: { id: { in: [clientId, masseurId] } } });
    await prisma.$disconnect();
  });
  it("blocks modification while a complaint is open and allows it after resolution", async () => {
    const review = await prisma.masseurReview.create({ data: { authorId: clientId, masseurId, authorName: "Test", stars: 5, body: "original", listedAt: new Date() } });
    const report = await complaint(prisma, { reporterId: masseurId, reviewId: review.id, category: "spam", body: "Check this review" });
    expect(report.ok).toBe(true);
    await expect(writes.updateMasseurReview({ authorId: clientId, reviewId: review.id, stars: 4, body: "changed" })).rejects.toMatchObject({ code: "review_under_complaint" });
    await expect(writes.deleteMasseurReview({ authorId: clientId, reviewId: review.id })).rejects.toMatchObject({ code: "review_under_complaint" });
    expect((await prisma.masseurReview.findUniqueOrThrow({ where: { id: review.id } })).body).toBe("original");
    await prisma.complaint.updateMany({ where: { reviewId: review.id }, data: { status: "resolved", resolvedAt: new Date() } });
    await writes.updateMasseurReview({ authorId: clientId, reviewId: review.id, stars: 4, body: "changed" });
    await writes.deleteMasseurReview({ authorId: clientId, reviewId: review.id });
    expect(await prisma.masseurReview.findUnique({ where: { id: review.id } })).toBeNull();
  });
});
