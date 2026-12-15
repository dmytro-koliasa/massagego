import "server-only";

import { dictionaries } from "@/lib/i18n";
import type { Prisma } from "@/generated/prisma/client";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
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
  | "reply_exists"
  | "review_under_complaint";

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

async function requireActiveReviewUser(tx: Prisma.TransactionClient, id: string, portal: "client" | "masseur") {
  const user = await tx.user.findFirst({
    where: { id, portal, deletedAt: null, blockedAt: null },
    select: { id: true, name: true, preferredLocale: true, deletedAt: true },
  });
  if (!user) throw new ReviewWriteError("forbidden");
  return user;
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

  await prisma.$transaction(async (tx) => {
    await lockNotificationPrivacy(tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${options.authorId}), hashtext(${options.masseurId}))`;
    const [currentAuthor, currentMasseur] = await Promise.all([
      tx.user.findFirst({ where: { id: options.authorId, portal: "client", deletedAt: null, blockedAt: null }, select: { id: true, name: true, preferredLocale: true, deletedAt: true } }),
      tx.user.findFirst({ where: { id: options.masseurId, portal: "masseur", deletedAt: null, blockedAt: null }, select: { preferredLocale: true } }),
    ]);
    if (!currentAuthor || !currentMasseur) throw new ReviewWriteError("forbidden");
    const authorName = storedPersonName(currentAuthor);
    const locale = currentMasseur.preferredLocale === "uk" ? "uk" : "en";
    const copy = dictionaries[locale];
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
        body: truncate(copy.reviewInboxBody, 1000),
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
  const review = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    await requireActiveReviewUser(tx, options.authorId, "client");
    await tx.$queryRaw`SELECT id FROM "MasseurReview" WHERE id = ${options.reviewId} FOR UPDATE`;
    const review = await tx.masseurReview.findFirst({
      where: { id: options.reviewId, authorId: options.authorId, masseur: { deletedAt: null } },
      select: { id: true, masseurId: true },
    });
    if (!review) throw new ReviewWriteError("not_found");
    const openComplaint = await tx.complaint.findFirst({ where: { reviewId: options.reviewId, status: "open" }, select: { id: true } });
    if (openComplaint) throw new ReviewWriteError("review_under_complaint");
    const now = new Date();
    await tx.masseurReview.update({ where: { id: review.id }, data: {
      stars: options.stars, body: options.body, editedAt: now, listedAt: now,
    } });
    return review;
  });
  return listFor(review.masseurId, options.authorId);
}

export async function deleteMasseurReview(options: {
  authorId: string;
  reviewId: string;
}): Promise<ReviewListDto> {
  const review = await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    await requireActiveReviewUser(tx, options.authorId, "client");
    await tx.$queryRaw`SELECT id FROM "MasseurReview" WHERE id = ${options.reviewId} FOR UPDATE`;
    const review = await tx.masseurReview.findFirst({
      where: { id: options.reviewId, authorId: options.authorId }, select: { id: true, masseurId: true },
    });
    if (!review) throw new ReviewWriteError("not_found");
    const openComplaint = await tx.complaint.findFirst({ where: { reviewId: options.reviewId, status: "open" }, select: { id: true } });
    if (openComplaint) throw new ReviewWriteError("review_under_complaint");
    await tx.masseurReview.delete({ where: { id: review.id } });
    return review;
  });
  return listFor(review.masseurId, options.authorId);
}

export async function createMasseurReply(options: {
  masseurId: string;
  reviewId: string;
  body: string;
}): Promise<ReviewListDto> {
  const masseur = await activeMasseur(options.masseurId);
  if (!masseur) throw new ReviewWriteError("forbidden");
  try {
    await prisma.$transaction(async tx => {
      await lockNotificationPrivacy(tx);
      await requireActiveReviewUser(tx, options.masseurId, "masseur");
      const review = await tx.masseurReview.findFirst({
        where: { id: options.reviewId, masseurId: options.masseurId },
        select: { id: true, reply: { select: { id: true } } },
      });
      if (!review) throw new ReviewWriteError("not_found");
      if (review.reply) throw new ReviewWriteError("reply_exists");
      await tx.masseurReviewReply.create({ data: {
        reviewId: review.id, authorName: storedPersonName(masseur), body: options.body,
      } });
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
  await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    await requireActiveReviewUser(tx, options.masseurId, "masseur");
    const reply = await tx.masseurReviewReply.findFirst({
      where: { reviewId: options.reviewId, review: { masseurId: options.masseurId } },
      select: { id: true },
    });
    if (!reply) throw new ReviewWriteError("not_found");
    await tx.masseurReviewReply.update({ where: { id: reply.id }, data: { body: options.body, editedAt: new Date() } });
  });
  return listFor(masseur.id, null);
}

export async function deleteMasseurReply(options: {
  masseurId: string;
  reviewId: string;
}): Promise<ReviewListDto> {
  const masseur = await activeMasseur(options.masseurId);
  if (!masseur) throw new ReviewWriteError("forbidden");
  await prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    await requireActiveReviewUser(tx, options.masseurId, "masseur");
    const reply = await tx.masseurReviewReply.findFirst({
      where: { reviewId: options.reviewId, review: { masseurId: options.masseurId } },
      select: { id: true },
    });
    if (!reply) throw new ReviewWriteError("not_found");
    await tx.masseurReviewReply.delete({ where: { id: reply.id } });
  });
  return listFor(masseur.id, null);
}
