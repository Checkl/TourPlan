-- Schweizer System: Paarungen ab Runde 2 stehen je Phase in "swissPairings"
ALTER TYPE "SlotSourceType" ADD VALUE 'SWISS_PAIRING';

ALTER TABLE "Stage" ADD COLUMN     "swissPairings" JSONB NOT NULL DEFAULT '{}';
