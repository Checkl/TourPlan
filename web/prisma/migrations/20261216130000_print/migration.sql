-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "printLogo" BYTEA,
ADD COLUMN     "printLogoType" TEXT,
ADD COLUMN     "printOrganizer" TEXT,
ADD COLUMN     "printSigner" TEXT;

