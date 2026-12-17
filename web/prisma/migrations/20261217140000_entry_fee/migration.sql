-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "paidAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "entryFeeCents" INTEGER,
ADD COLUMN     "paymentBic" TEXT,
ADD COLUMN     "paymentHolder" TEXT,
ADD COLUMN     "paymentIban" TEXT,
ADD COLUMN     "paymentNote" TEXT;

