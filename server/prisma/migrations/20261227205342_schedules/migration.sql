-- CreateEnum
CREATE TYPE "ScheduleKind" AS ENUM ('WATER', 'FERTILIZE', 'CHANGE_WATER');

-- CreateEnum
CREATE TYPE "SeasonKind" AS ENUM ('DAY_LENGTH', 'GROWING', 'WINTER');

-- CreateTable
CREATE TABLE "Schedule" (
    "plantId" TEXT NOT NULL,
    "kind" "ScheduleKind" NOT NULL,
    "days" INTEGER NOT NULL,
    "winterDays" INTEGER,
    "pausesInWinter" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Schedule_pkey" PRIMARY KEY ("plantId","kind")
);

-- CreateTable
CREATE TABLE "Home" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "season" "SeasonKind" NOT NULL,
    "latitude" INTEGER,

    CONSTRAINT "Home_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Schedule" ADD CONSTRAINT "Schedule_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "Schedule"
  ADD CONSTRAINT "Schedule_days_check" CHECK ("days" BETWEEN 1 AND 365 AND "winterDays" BETWEEN 1 AND 365),
  -- Pausing and a winter number are two different answers.
  ADD CONSTRAINT "Schedule_pause_check" CHECK (NOT "pausesInWinter" OR ("kind" = 'FERTILIZE' AND "winterDays" IS NULL)),
  ADD CONSTRAINT "Schedule_water_check" CHECK ("kind" <> 'CHANGE_WATER' OR "winterDays" IS NULL);

ALTER TABLE "Home"
  ADD CONSTRAINT "Home_one_row_check" CHECK ("id" = 1),
  ADD CONSTRAINT "Home_latitude_check" CHECK (("season" = 'DAY_LENGTH') = ("latitude" IS NOT NULL) AND "latitude" BETWEEN -90 AND 90);
