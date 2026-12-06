import "server-only";

import { dictionaries } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { isUniqueConstraintError } from "@/lib/rate-limit";
import { storedPersonName } from "@/lib/reviews/name";
import { listMasseurReviews } from "@/lib/reviews/queries";
import { REVIEW_CAP } from "@/lib/reviews/score";
import type { ReviewListDto } from "@/lib/reviews/types";

export type ReviewWriteCode =
  | "review_cap"
  | "not_found"
  | "forbidden"
  | "reply_exists";

export class ReviewWriteError extends Error {
  readonly code: ReviewWriteCode;

  constructor(code: ReviewWriteCode) {
    super(code);
    this.name = "ReviewWriteError";
    this.code = code;
  }
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

async function activeClient(userId: string) {
  return prisma.user.findFirst({
    where: {
      id: userId,
      portal: "client",
      deletedAt: null,
      blockedAt: null,
    },
    select: {
      id: true,
      name: true,
      nameEn: true,
      nameUk: true,
      preferredLocale: true,
      deletedAt: true,
    },
  });
}

async function activeMasseur(userId: string) {
  return prisma.user.findFirst({
    where: {
      id: userId,
      portal: "masseur",
      deletedAt: null,
      blockedAt: null,
    },
    select: {
      id: true,
      name: true,
      nameEn: true,
      nameUk: true,
      preferredLocale: true,
      timezone: true,
      deletedAt: true,
    },
  });
}

async function listFor(masseurId: string, viewerId: string | null) {
  const masseur = await prisma.user.findFirst({
    where: { id: masseurId, portal: "masseur" },
    select: { timezone: true },
  });
  return listMasseurReviews(masseurId, {
    timeZone: masseur?.timezone ?? "Europe/Kyiv",
    viewerId,
  });
}

export async function createMasseurReview(options: {
  authorId: string;
  masseurId: string;
  stars: number;
  body: string;
}): Promise<ReviewListDto> {
  const [author, masseur] = await Promise.all([
    activeClient(options.authorId),
    activeMasseur(options.masseurId),
  ]);
  if (!author || !masseur) throw new ReviewWriteError("forbidden");

  const authorName = storedPersonName(author);
  const locale = masseur.preferredLocale === "uk" ? "uk" : "en";
  const copy = dictionaries[locale];
  const noticeBody = copy.reviewInboxBody.replaceAll("{name}", authorName);

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${options.authorId}), hashtext(${options.masseurId}))`;
    // A hidden review still occupies a slot, so hiding one does not free it.
    const count = await tx.masseurReview.count({
      where: { authorId: options.authorId, masseurId: options.masseurId },
    });
    if (count >= REVIEW_CAP) throw new ReviewWriteError("review_cap");
    const now = new Date();
    await tx.masseurReview.create({
      data: {
        masseurId: options.masseurId,
        authorId: options.authorId,
        authorName,
        stars: options.stars,
        body: options.body,
        listedAt: now,
      },
    });
    await tx.inAppNotification.create({
      data: {
        userId: masseur.id,
        eventType: "review_received",
        title: truncate(copy.reviewInboxTitle, 200),
        body: truncate(noticeBody, 1000),
        href: "/masseur/dashboard#reviews",
      },
    });
  });

  return listFor(masseur.id, options.authorId);
}

export async function updateMasseurReview(options: {
  authorId: string;
  reviewId: string;
  stars: number;
  body: string;
}): Promise<ReviewListDto> {
  const author = await activeClient(options.authorId);
  if (!author) throw new ReviewWriteError("forbidden");
  const review = await prisma.masseurReview.findFirst({
    where: { id: options.reviewId, authorId: options.authorId },
    select: { id: true, masseurId: true },
  });
  if (!review) throw new ReviewWriteError("not_found");
  const now = new Date();
  await prisma.masseurReview.update({
    where: { id: review.id },
    data: {
      stars: options.stars,
      body: options.body,
      editedAt: now,
      listedAt: now,
    },
  });
  return listFor(review.masseurId, options.authorId);
}

export async function deleteMasseurReview(options: {
  authorId: string;
  reviewId: string;
}): Promise<ReviewListDto> {
  const author = await activeClient(options.authorId);
  if (!author) throw new ReviewWriteError("forbidden");
  const review = await prisma.masseurReview.findFirst({
    where: { id: options.reviewId, authorId: options.authorId },
    select: { id: true, masseurId: true },
  });
  if (!review) throw new ReviewWriteError("not_found");
  await prisma.masseurReview.delete({ where: { id: review.id } });
  return listFor(review.masseurId, options.authorId);
}

export async function createMasseurReply(options: {
  masseurId: string;
  reviewId: string;
  body: string;
}): Promise<ReviewListDto> {
  const masseur = await activeMasseur(options.masseurId);
  if (!masseur) throw new ReviewWriteError("forbidden");
  const review = await prisma.masseurReview.findFirst({
    where: { id: options.reviewId, masseurId: options.masseurId },
    select: { id: true, reply: { select: { id: true } } },
  });
  if (!review) throw new ReviewWriteError("not_found");
  if (review.reply) throw new ReviewWriteError("reply_exists");
  try {
    await prisma.masseurReviewReply.create({
      data: {
        reviewId: review.id,
        authorName: storedPersonName(masseur),
        body: options.body,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) throw new ReviewWriteError("reply_exists");
    throw error;
  }
  return listFor(masseur.id, null);
}

export async function updateMasseurReply(options: {
  masseurId: string;
  reviewId: string;
  body: string;
}): Promise<ReviewListDto> {
  const masseur = await activeMasseur(options.masseurId);
  if (!masseur) throw new ReviewWriteError("forbidden");
  const reply = await prisma.masseurReviewReply.findFirst({
    where: { reviewId: options.reviewId, review: { masseurId: options.masseurId } },
    select: { id: true },
  });
  if (!reply) throw new ReviewWriteError("not_found");
  await prisma.masseurReviewReply.update({
    where: { id: reply.id },
    data: { body: options.body, editedAt: new Date() },
  });
  return listFor(masseur.id, null);
}

export async function deleteMasseurReply(options: {
  masseurId: string;
  reviewId: string;
}): Promise<ReviewListDto> {
  const masseur = await activeMasseur(options.masseurId);
  if (!masseur) throw new ReviewWriteError("forbidden");
  const reply = await prisma.masseurReviewReply.findFirst({
    where: { reviewId: options.reviewId, review: { masseurId: options.masseurId } },
    select: { id: true },
  });
  if (!reply) throw new ReviewWriteError("not_found");
  await prisma.masseurReviewReply.delete({ where: { id: reply.id } });
  return listFor(masseur.id, null);
}
