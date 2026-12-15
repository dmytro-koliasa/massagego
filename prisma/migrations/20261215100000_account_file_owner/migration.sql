-- DropIndex
DROP INDEX "AccountFileDeletionTask_url_key";

-- AlterTable
ALTER TABLE "AccountFileDeletionTask" ADD COLUMN     "ownerId" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "AccountFileDeletionTask_ownerId_idx" ON "AccountFileDeletionTask"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "AccountFileDeletionTask_ownerId_url_key" ON "AccountFileDeletionTask"("ownerId", "url");
