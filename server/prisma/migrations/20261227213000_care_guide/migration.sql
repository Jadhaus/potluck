-- AlterTable
ALTER TABLE "Plant" ADD COLUMN "guide" TEXT;

-- AlterTable
ALTER TABLE "Schedule" ALTER COLUMN "days" DROP NOT NULL;

-- Rules Prisma can't describe in schema.prisma.

-- No number means no date is wanted, so there's nothing for winter to change.
ALTER TABLE "Schedule"
  ADD CONSTRAINT "Schedule_off_check" CHECK (
    "days" IS NOT NULL OR ("winterDays" IS NULL AND NOT "pausesInWinter" AND "kind" <> 'CHANGE_WATER')
  );
