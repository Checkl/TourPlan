-- AlterTable
ALTER TABLE "AppSettings" ADD COLUMN     "mailFromAddress" TEXT,
ADD COLUMN     "mailFromName" TEXT,
ADD COLUMN     "smtpHost" TEXT,
ADD COLUMN     "smtpPassEnc" TEXT,
ADD COLUMN     "smtpPort" INTEGER,
ADD COLUMN     "smtpUser" TEXT;
