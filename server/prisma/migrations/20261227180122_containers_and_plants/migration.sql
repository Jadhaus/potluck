-- CreateEnum
CREATE TYPE "Environment" AS ENUM ('INDOOR', 'OUTDOOR');

-- CreateEnum
CREATE TYPE "ContainerType" AS ENUM ('POT', 'HANGING_BASKET', 'WINDOW_BOX', 'PLANTER', 'RAISED_BED', 'GLASS', 'OTHER');

-- CreateEnum
CREATE TYPE "ContainerMaterial" AS ENUM ('TERRACOTTA', 'GLAZED_CERAMIC', 'PLASTIC', 'FABRIC', 'WOOD', 'METAL', 'CONCRETE', 'GLASS', 'OTHER');

-- CreateEnum
CREATE TYPE "PlacementKind" AS ENUM ('CONTAINER', 'WATER', 'GROUND');

-- CreateTable
CREATE TABLE "Location" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "environment" "Environment" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Container" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "type" "ContainerType" NOT NULL,
    "material" "ContainerMaterial",
    "diameterMm" INTEGER,
    "heightMm" INTEGER,
    "hasDrainage" BOOLEAN,
    "soil" TEXT,
    "hasMossPole" BOOLEAN NOT NULL DEFAULT false,
    "locationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Container_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plant" (
    "id" TEXT NOT NULL,
    "nickname" TEXT,
    "species" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantParent" (
    "childId" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,

    CONSTRAINT "PlantParent_pkey" PRIMARY KEY ("childId","parentId")
);

-- CreateTable
CREATE TABLE "Placement" (
    "id" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "kind" "PlacementKind" NOT NULL,
    "containerId" TEXT,
    "locationId" TEXT,
    "startedOn" DATE NOT NULL,
    "endedOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Placement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Location_name_key" ON "Location"("name");

-- CreateIndex
CREATE INDEX "Container_locationId_idx" ON "Container"("locationId");

-- CreateIndex
CREATE INDEX "PlantParent_parentId_idx" ON "PlantParent"("parentId");

-- CreateIndex
CREATE INDEX "Placement_plantId_startedOn_idx" ON "Placement"("plantId", "startedOn");

-- CreateIndex
CREATE INDEX "Placement_containerId_idx" ON "Placement"("containerId");

-- CreateIndex
CREATE INDEX "Placement_locationId_idx" ON "Placement"("locationId");

-- AddForeignKey
ALTER TABLE "Container" ADD CONSTRAINT "Container_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantParent" ADD CONSTRAINT "PlantParent_childId_fkey" FOREIGN KEY ("childId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantParent" ADD CONSTRAINT "PlantParent_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Placement" ADD CONSTRAINT "Placement_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Placement" ADD CONSTRAINT "Placement_containerId_fkey" FOREIGN KEY ("containerId") REFERENCES "Container"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Placement" ADD CONSTRAINT "Placement_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules Prisma can't describe in schema.prisma.

-- A plant is in one place at a time.
CREATE UNIQUE INDEX "Placement_current_plant_key" ON "Placement"("plantId") WHERE "endedOn" IS NULL;

ALTER TABLE "Placement"
  ADD CONSTRAINT "Placement_dates_check" CHECK ("endedOn" >= "startedOn"),
  -- A container exactly when the kind says so, and never a second location.
  ADD CONSTRAINT "Placement_kind_check" CHECK (("kind" = 'CONTAINER') = ("containerId" IS NOT NULL)),
  ADD CONSTRAINT "Placement_location_check" CHECK ("containerId" IS NULL OR "locationId" IS NULL);

ALTER TABLE "Plant"
  ADD CONSTRAINT "Plant_name_check" CHECK ("nickname" IS NOT NULL OR "species" IS NOT NULL);

ALTER TABLE "PlantParent"
  ADD CONSTRAINT "PlantParent_not_itself_check" CHECK ("childId" <> "parentId");
