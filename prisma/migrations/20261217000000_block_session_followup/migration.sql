-- CreateEnum
CREATE TYPE "BlockContactStatus" AS ENUM ('needs_contact', 'contacted', 'contact_failed');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationEventType" ADD VALUE 'booking_cancelled_for_client';
ALTER TYPE "NotificationEventType" ADD VALUE 'booking_cancelled_for_masseur';

-- CreateTable
CREATE TABLE "BlockCancellationFollowUp" (
    "bookingId" TEXT NOT NULL,
    "contactPortal" TEXT NOT NULL,
    "status" "BlockContactStatus" NOT NULL DEFAULT 'needs_contact',
    "lastActorUserId" TEXT,
    "deadline" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlockCancellationFollowUp_pkey" PRIMARY KEY ("bookingId")
);

-- CreateIndex
CREATE INDEX "BlockCancellationFollowUp_status_deadline_idx" ON "BlockCancellationFollowUp"("status", "deadline");

-- AddForeignKey
ALTER TABLE "BlockCancellationFollowUp" ADD CONSTRAINT "BlockCancellationFollowUp_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
