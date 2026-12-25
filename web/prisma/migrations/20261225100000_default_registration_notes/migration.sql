-- CreateEnum
CREATE TYPE "RegistrationNotesMode" AS ENUM ('DEFAULT', 'EXTEND', 'REPLACE');

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "registrationNotesMode" "RegistrationNotesMode" NOT NULL DEFAULT 'DEFAULT';

-- Turniere mit eigenem Text zeigen weiterhin genau diesen
UPDATE "Tournament" SET "registrationNotesMode" = 'REPLACE' WHERE "registrationNotes" IS NOT NULL;

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "registrationNotes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);
