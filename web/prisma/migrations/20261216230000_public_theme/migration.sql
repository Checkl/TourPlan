-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN "themePrimary" TEXT,
ADD COLUMN "themeAccent" TEXT,
ADD COLUMN "heroImage" BYTEA,
ADD COLUMN "heroImageType" TEXT;
