-- AlterEnum
ALTER TYPE "StageType" ADD VALUE 'PAIRINGS';

-- DropIndex
DROP INDEX "Match_stageId_idx";

-- DropIndex
DROP INDEX "Slot_stageId_idx";

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "key" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Slot" DROP COLUMN "sourceGroupId",
DROP COLUMN "sourceMatchId",
ADD COLUMN     "key" TEXT NOT NULL,
ADD COLUMN     "sourceGroupIndex" INTEGER,
ADD COLUMN     "sourceMatchKey" TEXT;

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "drawOrder" JSONB NOT NULL DEFAULT '[]';

-- CreateIndex
CREATE UNIQUE INDEX "Match_stageId_key_key" ON "Match"("stageId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "Slot_stageId_key_key" ON "Slot"("stageId", "key");

