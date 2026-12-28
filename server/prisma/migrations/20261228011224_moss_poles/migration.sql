-- CreateEnum
CREATE TYPE "PoleMaterial" AS ENUM ('MOSS', 'COIR', 'OTHER');

-- AlterEnum
ALTER TYPE "CareKind" ADD VALUE 'WET_POLE';
ALTER TYPE "CareKind" ADD VALUE 'TIE_IN';
ALTER TYPE "CareKind" ADD VALUE 'EXTEND_POLE';

-- AlterEnum
ALTER TYPE "ScheduleKind" ADD VALUE 'WET_POLE';
ALTER TYPE "ScheduleKind" ADD VALUE 'TIE_IN';
ALTER TYPE "ScheduleKind" ADD VALUE 'EXTEND_POLE';

-- CreateTable
CREATE TABLE "MossPole" (
    "containerId" TEXT NOT NULL,
    "material" "PoleMaterial",
    "heightMm" INTEGER,
    "addedOn" DATE,

    CONSTRAINT "MossPole_pkey" PRIMARY KEY ("containerId")
);

-- CreateTable
CREATE TABLE "PoleSchedule" (
    "poleId" TEXT NOT NULL,
    "kind" "ScheduleKind" NOT NULL,
    "days" INTEGER,

    CONSTRAINT "PoleSchedule_pkey" PRIMARY KEY ("poleId","kind")
);

-- AddForeignKey
ALTER TABLE "MossPole" ADD CONSTRAINT "MossPole_containerId_fkey" FOREIGN KEY ("containerId") REFERENCES "Container"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PoleSchedule" ADD CONSTRAINT "PoleSchedule_poleId_fkey" FOREIGN KEY ("poleId") REFERENCES "MossPole"("containerId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every pot that had a pole keeps it, with its details not known yet.
INSERT INTO "MossPole" ("containerId") SELECT "id" FROM "Container" WHERE "hasMossPole";

-- AlterTable
ALTER TABLE "Container" DROP COLUMN "hasMossPole";

-- Rules Prisma can't describe in schema.prisma. The kinds are compared as text, because a new one
-- can't be used in the migration that adds it.

ALTER TABLE "MossPole"
  ADD CONSTRAINT "MossPole_heightMm_check" CHECK ("heightMm" > 0);

ALTER TABLE "PoleSchedule"
  ADD CONSTRAINT "PoleSchedule_days_check" CHECK ("days" BETWEEN 1 AND 365),
  ADD CONSTRAINT "PoleSchedule_kind_check" CHECK ("kind"::text IN ('WET_POLE', 'TIE_IN', 'EXTEND_POLE'));

ALTER TABLE "Schedule"
  ADD CONSTRAINT "Schedule_kind_check" CHECK ("kind"::text NOT IN ('WET_POLE', 'TIE_IN', 'EXTEND_POLE'));

-- A pole belongs to its pot, and so does its care.
ALTER TABLE "CareEntry"
  ADD CONSTRAINT "CareEntry_pole_care_check" CHECK ("containerId" IS NOT NULL OR "kind"::text NOT IN ('WET_POLE', 'TIE_IN', 'EXTEND_POLE'));
