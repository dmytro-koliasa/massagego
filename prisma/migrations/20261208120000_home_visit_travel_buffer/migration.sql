-- Home-visit travel as a multi-hour total block + travel notes (#298).
-- Defaults only: do not invent placeholder note copy for existing rows.
ALTER TABLE "User" ADD COLUMN "homeVisitMinHours" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "User" ADD COLUMN "homeVisitTravelNoteEn" TEXT;
ALTER TABLE "User" ADD COLUMN "homeVisitTravelNoteUk" TEXT;
