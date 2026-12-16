-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "bookingGroupId" TEXT,
ADD COLUMN     "bookingGroupSize" INTEGER;

-- CreateIndex
CREATE INDEX "Booking_clientUserId_bookingGroupId_idx" ON "Booking"("clientUserId", "bookingGroupId");
