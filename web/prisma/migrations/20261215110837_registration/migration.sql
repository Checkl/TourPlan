-- AlterEnum
BEGIN;
CREATE TYPE "TeamStatus_new" AS ENUM ('PENDING', 'CONFIRMED', 'WAITLIST');
ALTER TABLE "public"."Team" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Team" ALTER COLUMN "status" TYPE "TeamStatus_new" USING ("status"::text::"TeamStatus_new");
ALTER TYPE "TeamStatus" RENAME TO "TeamStatus_old";
ALTER TYPE "TeamStatus_new" RENAME TO "TeamStatus";
DROP TYPE "public"."TeamStatus_old";
ALTER TABLE "Team" ALTER COLUMN "status" SET DEFAULT 'CONFIRMED';
COMMIT;

-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "extraFields" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "viaForm" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "registrationFields" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "registrationNeedsApproval" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "showTeamList" BOOLEAN NOT NULL DEFAULT true;

