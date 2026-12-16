-- AlterTable
ALTER TABLE "InAppNotification" ADD COLUMN     "deliveryKey" TEXT;

-- AlterTable
ALTER TABLE "NotificationOutbox" ADD COLUMN     "deliveryKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "InAppNotification_deliveryKey_key" ON "InAppNotification"("deliveryKey");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationOutbox_deliveryKey_key" ON "NotificationOutbox"("deliveryKey");
