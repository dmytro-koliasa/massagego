-- AlterEnum
ALTER TYPE "NotificationEventType" ADD VALUE 'review_received';

-- CreateTable
CREATE TABLE "MasseurReview" (
    "id" TEXT NOT NULL,
    "masseurId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorName" VARCHAR(200) NOT NULL,
    "stars" INTEGER NOT NULL,
    "body" VARCHAR(500) NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMP(3),
    "listedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MasseurReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasseurReviewReply" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "authorName" VARCHAR(200) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMP(3),

    CONSTRAINT "MasseurReviewReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MasseurReviewReply_reviewId_key" ON "MasseurReviewReply"("reviewId");

-- CreateIndex
CREATE INDEX "MasseurReview_masseurId_listedAt_idx" ON "MasseurReview"("masseurId", "listedAt");

-- CreateIndex
CREATE INDEX "MasseurReview_authorId_masseurId_idx" ON "MasseurReview"("authorId", "masseurId");

-- AddForeignKey
ALTER TABLE "MasseurReview" ADD CONSTRAINT "MasseurReview_masseurId_fkey" FOREIGN KEY ("masseurId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MasseurReview" ADD CONSTRAINT "MasseurReview_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MasseurReviewReply" ADD CONSTRAINT "MasseurReviewReply_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "MasseurReview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MasseurReview" ADD CONSTRAINT "MasseurReview_stars_check" CHECK ("stars" >= 1 AND "stars" <= 5);
