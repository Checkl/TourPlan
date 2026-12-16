-- CreateEnum
CREATE TYPE "ResultCodeType" AS ENUM ('COURT', 'TEAM');

-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "tieOrder" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "enteredAt" TIMESTAMP(3),
ADD COLUMN     "enteredBy" TEXT;

-- AlterTable
ALTER TABLE "Stage" ADD COLUMN     "tieOrder" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "resultCodeType" "ResultCodeType" NOT NULL DEFAULT 'COURT';

-- CreateIndex
CREATE UNIQUE INDEX "Court_accessCode_key" ON "Court"("accessCode");

-- CreateIndex
CREATE UNIQUE INDEX "Team_accessCode_key" ON "Team"("accessCode");

