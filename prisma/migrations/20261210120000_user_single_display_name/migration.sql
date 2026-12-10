-- #315: backfill User.name from bilingual person columns (Uk over En on conflict).
-- Keep nameEn/nameUk for one-release echo; drop in a follow-up.

UPDATE "User"
SET "name" = CASE
  WHEN NULLIF(BTRIM("name"), '') IS NOT NULL THEN BTRIM("name")
  WHEN NULLIF(BTRIM("nameUk"), '') IS NOT NULL
       AND NULLIF(BTRIM("nameEn"), '') IS NULL THEN BTRIM("nameUk")
  WHEN NULLIF(BTRIM("nameEn"), '') IS NOT NULL
       AND NULLIF(BTRIM("nameUk"), '') IS NULL THEN BTRIM("nameEn")
  WHEN NULLIF(BTRIM("nameUk"), '') IS NOT NULL
       AND NULLIF(BTRIM("nameEn"), '') IS NOT NULL THEN BTRIM("nameUk")
  ELSE "name"
END
WHERE
  NULLIF(BTRIM(COALESCE("name", '')), '') IS NULL
  AND (
    NULLIF(BTRIM(COALESCE("nameUk", '')), '') IS NOT NULL
    OR NULLIF(BTRIM(COALESCE("nameEn", '')), '') IS NOT NULL
  );

-- Echo: align legacy columns with canonical name for deploy-safe reads.
UPDATE "User"
SET
  "nameEn" = NULLIF(BTRIM("name"), ''),
  "nameUk" = NULLIF(BTRIM("name"), '')
WHERE NULLIF(BTRIM(COALESCE("name", '')), '') IS NOT NULL;
