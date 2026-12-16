-- CreateEnum
CREATE TYPE "CertOrientation" AS ENUM ('LANDSCAPE', 'PORTRAIT');

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN "certOrientation" "CertOrientation" NOT NULL DEFAULT 'LANDSCAPE',
ADD COLUMN "certBackground" BYTEA,
ADD COLUMN "certBackgroundType" TEXT;
