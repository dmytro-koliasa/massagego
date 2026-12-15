import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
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

async function activeLiker(tx: Prisma.TransactionClient, userId: string) {
  return tx.user.findFirst({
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
  return prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const liker = await activeLiker(tx, options.userId);
    if (!liker) throw new ReviewLikeError("forbidden");

    const review = await tx.masseurReview.findFirst({
      where: { id: options.reviewId, hiddenAt: null, masseur: { deletedAt: null } },
      select: { id: true, authorId: true },
    });
    if (!review) throw new ReviewLikeError("not_found");
    if (review.authorId === options.userId) {
      throw new ReviewLikeError("own_content");
    }

    const existing = await tx.masseurReviewLike.findUnique({
      where: {
        reviewId_userId: { reviewId: review.id, userId: options.userId },
      },
      select: { id: true },
    });

    if (existing) {
      await tx.masseurReviewLike.delete({ where: { id: existing.id } });
    } else {
      await tx.masseurReviewLike.create({
        data: { reviewId: review.id, userId: options.userId },
      });
    }

    const likeCount = await tx.masseurReviewLike.count({
      where: { reviewId: review.id },
    });
    return { likeCount, likedByMe: !existing };
  });
}

export async function toggleReplyLike(options: {
  userId: string;
  replyId: string;
}): Promise<LikeToggleResult> {
  return prisma.$transaction(async tx => {
    await lockNotificationPrivacy(tx);
    const liker = await activeLiker(tx, options.userId);
    if (!liker) throw new ReviewLikeError("forbidden");

    const reply = await tx.masseurReviewReply.findFirst({
      where: {
        id: options.replyId,
        review: { hiddenAt: null, masseur: { deletedAt: null } },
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

    const existing = await tx.masseurReviewReplyLike.findUnique({
      where: {
        replyId_userId: { replyId: reply.id, userId: options.userId },
      },
      select: { id: true },
    });

    if (existing) {
      await tx.masseurReviewReplyLike.delete({ where: { id: existing.id } });
    } else {
      await tx.masseurReviewReplyLike.create({
        data: { replyId: reply.id, userId: options.userId },
      });
    }

    const likeCount = await tx.masseurReviewReplyLike.count({
      where: { replyId: reply.id },
    });
    return { likeCount, likedByMe: !existing };
  });
}
