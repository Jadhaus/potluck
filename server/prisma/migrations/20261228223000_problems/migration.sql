-- CreateEnum
CREATE TYPE "ProblemKind" AS ENUM ('SPIDER_MITES', 'APHIDS', 'MEALYBUGS', 'SCALE', 'WHITEFLIES', 'THRIPS', 'FUNGUS_GNATS', 'ROOT_ROT', 'LEAF_SPOT', 'POWDERY_MILDEW', 'OTHER');

-- CreateEnum
CREATE TYPE "ProblemOutcome" AS ENUM ('GONE', 'STOPPED');

-- CreateTable
CREATE TABLE "Problem" (
    "id" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "kind" "ProblemKind" NOT NULL,
    "name" TEXT,
    "foundOn" DATE NOT NULL,
    "notes" TEXT,
    "treatment" TEXT,
    "everyDays" INTEGER NOT NULL,
    "times" INTEGER NOT NULL,
    "apart" BOOLEAN NOT NULL,
    "nearbyOn" DATE,
    "outcome" "ProblemOutcome",
    "endedOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Problem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Treatment" (
    "id" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "doneOn" DATE NOT NULL,
    "doneById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Treatment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Problem_plantId_idx" ON "Problem"("plantId");

-- CreateIndex
CREATE UNIQUE INDEX "Treatment_problemId_doneOn_key" ON "Treatment"("problemId", "doneOn");

-- AddForeignKey
ALTER TABLE "Problem" ADD CONSTRAINT "Problem_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Treatment" ADD CONSTRAINT "Treatment_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Treatment" ADD CONSTRAINT "Treatment_doneById_fkey" FOREIGN KEY ("doneById") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "Problem"
  ADD CONSTRAINT "Problem_everyDays_check" CHECK ("everyDays" BETWEEN 1 AND 365),
  ADD CONSTRAINT "Problem_times_check" CHECK ("times" BETWEEN 1 AND 99),
  ADD CONSTRAINT "Problem_name_check" CHECK ("kind" = 'OTHER' OR "name" IS NULL),
  ADD CONSTRAINT "Problem_ended_check" CHECK (("outcome" IS NULL) = ("endedOn" IS NULL) AND "endedOn" >= "foundOn");
