-- Likes on public reviews and replies (#293).

CREATE TABLE "MasseurReviewLike" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MasseurReviewLike_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MasseurReviewReplyLike" (
    "id" TEXT NOT NULL,
    "replyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MasseurReviewReplyLike_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MasseurReviewLike_reviewId_userId_key" ON "MasseurReviewLike"("reviewId", "userId");

CREATE INDEX "MasseurReviewLike_userId_idx" ON "MasseurReviewLike"("userId");

CREATE UNIQUE INDEX "MasseurReviewReplyLike_replyId_userId_key" ON "MasseurReviewReplyLike"("replyId", "userId");

CREATE INDEX "MasseurReviewReplyLike_userId_idx" ON "MasseurReviewReplyLike"("userId");

ALTER TABLE "MasseurReviewLike" ADD CONSTRAINT "MasseurReviewLike_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "MasseurReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MasseurReviewLike" ADD CONSTRAINT "MasseurReviewLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MasseurReviewReplyLike" ADD CONSTRAINT "MasseurReviewReplyLike_replyId_fkey" FOREIGN KEY ("replyId") REFERENCES "MasseurReviewReply"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MasseurReviewReplyLike" ADD CONSTRAINT "MasseurReviewReplyLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
