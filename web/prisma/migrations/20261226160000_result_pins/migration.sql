-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "resultPin" TEXT;

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "confirmWithPin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pinLength" INTEGER NOT NULL DEFAULT 4;
