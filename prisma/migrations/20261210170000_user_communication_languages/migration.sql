-- Preferred spoken languages for contact (chips; not site UI locale).
ALTER TABLE "User" ADD COLUMN "communicationLanguages" TEXT NOT NULL DEFAULT '[]';

-- Seed from preferredLocale so existing clients keep a sensible default.
UPDATE "User"
SET "communicationLanguages" = CASE
  WHEN "preferredLocale" = 'uk' THEN '["uk"]'
  ELSE '["en"]'
END
WHERE "communicationLanguages" = '[]';
