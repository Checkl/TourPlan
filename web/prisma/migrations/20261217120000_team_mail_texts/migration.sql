-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN "teamMailsEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "teamMailTexts" JSONB NOT NULL DEFAULT '{}';
