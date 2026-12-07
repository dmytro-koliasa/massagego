import "server-only";

import { prisma } from "@/lib/prisma";

export type ReviewLikeCode =
  | "not_found"
  | "forbidden"
  | "own_content";

export class ReviewLikeError extends Error {
  readonly code: ReviewLikeCode;

  constructor(code: ReviewLikeCode) {
    super(code);
    this.name = "ReviewLikeError";
    this.code = code;
  }
}

export type LikeToggleResult = {
  likeCount: number;
  likedByMe: boolean;
};

async function activeLiker(userId: string) {
  return prisma.user.findFirst({
    where: {
      id: userId,
      portal: { in: ["client", "masseur"] },
      deletedAt: null,
      blockedAt: null,
    },
    select: { id: true },
  });
}

export async function toggleReviewLike(options: {
  userId: string;
  reviewId: string;
}): Promise<LikeToggleResult> {
  const liker = await activeLiker(options.userId);
  if (!liker) throw new ReviewLikeError("forbidden");

  const review = await prisma.masseurReview.findFirst({
    where: { id: options.reviewId, hiddenAt: null },
    select: { id: true, authorId: true },
  });
  if (!review) throw new ReviewLikeError("not_found");
  if (review.authorId === options.userId) {
    throw new ReviewLikeError("own_content");
  }

  const existing = await prisma.masseurReviewLike.findUnique({
    where: {
      reviewId_userId: { reviewId: review.id, userId: options.userId },
    },
    select: { id: true },
  });

  if (existing) {
    await prisma.masseurReviewLike.delete({ where: { id: existing.id } });
  } else {
    await prisma.masseurReviewLike.create({
      data: { reviewId: review.id, userId: options.userId },
    });
  }

  const likeCount = await prisma.masseurReviewLike.count({
    where: { reviewId: review.id },
  });
  return { likeCount, likedByMe: !existing };
}

export async function toggleReplyLike(options: {
  userId: string;
  replyId: string;
}): Promise<LikeToggleResult> {
  const liker = await activeLiker(options.userId);
  if (!liker) throw new ReviewLikeError("forbidden");

  const reply = await prisma.masseurReviewReply.findFirst({
    where: {
      id: options.replyId,
      review: { hiddenAt: null },
    },
    select: {
      id: true,
      review: { select: { masseurId: true } },
    },
  });
  if (!reply) throw new ReviewLikeError("not_found");
  if (reply.review.masseurId === options.userId) {
    throw new ReviewLikeError("own_content");
  }

  const existing = await prisma.masseurReviewReplyLike.findUnique({
    where: {
      replyId_userId: { replyId: reply.id, userId: options.userId },
    },
    select: { id: true },
  });

  if (existing) {
    await prisma.masseurReviewReplyLike.delete({ where: { id: existing.id } });
  } else {
    await prisma.masseurReviewReplyLike.create({
      data: { replyId: reply.id, userId: options.userId },
    });
  }

  const likeCount = await prisma.masseurReviewReplyLike.count({
    where: { replyId: reply.id },
  });
  return { likeCount, likedByMe: !existing };
}
