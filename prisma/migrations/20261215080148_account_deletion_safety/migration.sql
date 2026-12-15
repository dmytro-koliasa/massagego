-- AlterEnum
ALTER TYPE "NotificationOutboxStatus" ADD VALUE 'uncertain';

-- CreateTable
CREATE TABLE "AccountFileDeletionTask" (
    "id" TEXT NOT NULL,
    "url" VARCHAR(2048) NOT NULL,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountFileDeletionTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountFileDeletionTask_url_key" ON "AccountFileDeletionTask"("url");

-- CreateIndex
CREATE INDEX "AccountFileDeletionTask_nextAttemptAt_idx" ON "AccountFileDeletionTask"("nextAttemptAt");
