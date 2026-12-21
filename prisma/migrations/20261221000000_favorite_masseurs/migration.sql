-- CreateTable
CREATE TABLE "FavoriteMasseur" (
    "id" TEXT NOT NULL,
    "clientUserId" TEXT NOT NULL,
    "masseurUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FavoriteMasseur_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FavoriteMasseur_masseurUserId_idx" ON "FavoriteMasseur"("masseurUserId");

-- CreateIndex
CREATE UNIQUE INDEX "FavoriteMasseur_clientUserId_masseurUserId_key" ON "FavoriteMasseur"("clientUserId", "masseurUserId");

-- AddForeignKey
ALTER TABLE "FavoriteMasseur" ADD CONSTRAINT "FavoriteMasseur_clientUserId_fkey" FOREIGN KEY ("clientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FavoriteMasseur" ADD CONSTRAINT "FavoriteMasseur_masseurUserId_fkey" FOREIGN KEY ("masseurUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
