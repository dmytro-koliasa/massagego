-- #283: place of service + optional client address on bookings.
ALTER TABLE "Booking" ADD COLUMN "servicePlace" TEXT NOT NULL DEFAULT 'private_office';
ALTER TABLE "Booking" ADD COLUMN "clientAddress" TEXT;

-- Legacy rows: prefer masseur's first non–home_visit place, else home_visit, else default.
UPDATE "Booking" AS b
SET "servicePlace" = CASE
  WHEN u."servicePlaces" LIKE '%"private_office"%' THEN 'private_office'
  WHEN u."servicePlaces" LIKE '%"clinic"%' THEN 'clinic'
  WHEN u."servicePlaces" LIKE '%"sports_center"%' THEN 'sports_center'
  WHEN u."servicePlaces" LIKE '%"home_visit"%' THEN 'home_visit'
  ELSE 'private_office'
END
FROM "User" AS u
WHERE b."masseurId" = u."id";
