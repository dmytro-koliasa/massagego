-- CreateTable
CREATE TABLE "TimeOff" (
    "id" TEXT NOT NULL,
    "masseurId" TEXT NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimeOff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TimeOff_masseurId_end_idx" ON "TimeOff"("masseurId", "end");

-- AddForeignKey
ALTER TABLE "TimeOff" ADD CONSTRAINT "TimeOff_masseurId_fkey" FOREIGN KEY ("masseurId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
