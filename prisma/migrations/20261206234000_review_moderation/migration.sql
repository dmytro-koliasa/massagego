-- Hide a review from public lists, and let a complaint point at it (#284).

ALTER TABLE "MasseurReview" ADD COLUMN "hiddenAt" TIMESTAMP(3);

ALTER TABLE "Complaint" ADD COLUMN "reviewId" TEXT;

CREATE INDEX "Complaint_reviewId_idx" ON "Complaint"("reviewId");

ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "MasseurReview"("id") ON DELETE SET NULL ON UPDATE CASCADE;
