-- CreateTable
CREATE TABLE "Postponement" (
    "id" TEXT NOT NULL,
    "kind" "ScheduleKind" NOT NULL,
    "containerId" TEXT,
    "plantId" TEXT,
    "madeOn" DATE NOT NULL,
    "until" DATE,

    CONSTRAINT "Postponement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Postponement_containerId_kind_key" ON "Postponement"("containerId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "Postponement_plantId_kind_key" ON "Postponement"("plantId", "kind");

-- AddForeignKey
ALTER TABLE "Postponement" ADD CONSTRAINT "Postponement_containerId_fkey" FOREIGN KEY ("containerId") REFERENCES "Container"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Postponement" ADD CONSTRAINT "Postponement_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "Postponement"
  ADD CONSTRAINT "Postponement_target_check" CHECK (("containerId" IS NULL) <> ("plantId" IS NULL)),
  -- A pot is watered and fertilized. A plant with no pot only has dates in water.
  ADD CONSTRAINT "Postponement_kind_check" CHECK (("kind" = 'CHANGE_WATER') = ("plantId" IS NOT NULL)),
  ADD CONSTRAINT "Postponement_until_check" CHECK ("until" > "madeOn");
