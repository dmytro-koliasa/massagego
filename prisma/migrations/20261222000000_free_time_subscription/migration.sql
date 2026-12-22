-- AlterEnum
ALTER TYPE "NotificationEventType" ADD VALUE 'free_time_available';

-- CreateEnum
CREATE TYPE "FreeTimeSubscriptionStatus" AS ENUM ('active', 'off', 'inactive', 'expired');

-- CreateTable
CREATE TABLE "FreeTimeSubscription" (
    "id" TEXT NOT NULL,
    "clientUserId" TEXT NOT NULL,
    "masseurUserId" TEXT NOT NULL,
    "dateFrom" VARCHAR(10) NOT NULL,
    "dateTo" VARCHAR(10) NOT NULL,
    "fromMinute" INTEGER NOT NULL,
    "toMinute" INTEGER NOT NULL,
    "homeVisit" BOOLEAN NOT NULL DEFAULT false,
    "status" "FreeTimeSubscriptionStatus" NOT NULL DEFAULT 'active',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "reportedJson" TEXT NOT NULL DEFAULT '[]',
    "lastCheckedAt" TIMESTAMP(3),
    "lastNotifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FreeTimeSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FreeTimeSubscription_masseurUserId_idx" ON "FreeTimeSubscription"("masseurUserId");

-- CreateIndex
CREATE INDEX "FreeTimeSubscription_status_lastCheckedAt_idx" ON "FreeTimeSubscription"("status", "lastCheckedAt");

-- CreateIndex
CREATE INDEX "FreeTimeSubscription_expiresAt_idx" ON "FreeTimeSubscription"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "FreeTimeSubscription_clientUserId_masseurUserId_key" ON "FreeTimeSubscription"("clientUserId", "masseurUserId");

-- AddForeignKey
ALTER TABLE "FreeTimeSubscription" ADD CONSTRAINT "FreeTimeSubscription_clientUserId_fkey" FOREIGN KEY ("clientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FreeTimeSubscription" ADD CONSTRAINT "FreeTimeSubscription_masseurUserId_fkey" FOREIGN KEY ("masseurUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
