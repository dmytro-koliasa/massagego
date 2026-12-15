-- CreateEnum
CREATE TYPE "UploadStorage" AS ENUM ('local', 'blob');

-- AlterTable
ALTER TABLE "AccountFileDeletionTask" ADD COLUMN     "storage" "UploadStorage";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "imageStorage" "UploadStorage";
