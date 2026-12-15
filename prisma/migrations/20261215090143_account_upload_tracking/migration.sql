-- CreateEnum
CREATE TYPE "AccountUploadStatus" AS ENUM ('processing', 'uncertain');

-- CreateTable
CREATE TABLE "AccountUploadAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "folder" VARCHAR(16) NOT NULL,
    "filename" VARCHAR(200) NOT NULL,
    "storage" "UploadStorage" NOT NULL,
    "status" "AccountUploadStatus" NOT NULL DEFAULT 'processing',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountUploadAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccountUploadAttempt_userId_status_idx" ON "AccountUploadAttempt"("userId", "status");
