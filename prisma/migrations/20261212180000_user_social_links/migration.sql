-- Optional social profile links (#310).
ALTER TABLE "User" ADD COLUMN "socialLinks" TEXT NOT NULL DEFAULT '[]';
