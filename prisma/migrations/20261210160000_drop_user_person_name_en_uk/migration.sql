-- #323: drop person nameEn/nameUk after the #315 echo window; `name` is canonical.
ALTER TABLE "User" DROP COLUMN "nameEn",
DROP COLUMN "nameUk";
