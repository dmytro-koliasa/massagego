-- Where the masseur works, and a list of addresses instead of one column (#282).
ALTER TABLE "User" ADD COLUMN "servicePlaces" TEXT NOT NULL DEFAULT '[]';

CREATE TABLE "MasseurAddress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MasseurAddress_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MasseurAddress_userId_sortOrder_idx" ON "MasseurAddress"("userId", "sortOrder");

ALTER TABLE "MasseurAddress" ADD CONSTRAINT "MasseurAddress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "MasseurAddress" ("id", "userId", "text", "sortOrder")
SELECT md5(random()::text || "id"), "id", btrim("address"), 0
FROM "User"
WHERE "address" IS NOT NULL AND btrim("address") <> '';

UPDATE "User"
SET "servicePlaces" = '["private_office"]'
WHERE "address" IS NOT NULL AND btrim("address") <> '';

ALTER TABLE "User" DROP COLUMN "address";
