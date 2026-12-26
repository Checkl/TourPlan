-- AlterTable
ALTER TABLE "AppSettings" ADD COLUMN     "paymentBic" TEXT,
ADD COLUMN     "paymentHolder" TEXT,
ADD COLUMN     "paymentIban" TEXT;

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "paymentOwnAccount" BOOLEAN NOT NULL DEFAULT false;

-- Turniere mit eingetragener Bankverbindung behalten genau diese
UPDATE "Tournament" SET "paymentOwnAccount" = true WHERE "paymentIban" IS NOT NULL;
