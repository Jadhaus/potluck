-- CreateEnum
CREATE TYPE "SoilMix" AS ENUM ('STANDARD', 'MOISTURE', 'CHUNKY', 'GRITTY', 'BARK', 'MOSS');

-- CreateEnum
CREATE TYPE "Window" AS ENUM ('NORTH', 'EAST', 'SOUTH', 'WEST', 'NONE');

-- CreateEnum
CREATE TYPE "WindowDistance" AS ENUM ('BESIDE', 'NEAR', 'AWAY', 'FAR');

-- AlterTable
ALTER TABLE "Container" ADD COLUMN     "growLightHours" INTEGER,
ADD COLUMN     "soilMix" "SoilMix",
ADD COLUMN     "window" "Window",
ADD COLUMN     "windowDistance" "WindowDistance";

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "Container"
  -- A distance needs a window that faces a known way.
  ADD CONSTRAINT "Container_windowDistance_check"
    CHECK (("windowDistance" IS NOT NULL) = ("window" IS NOT NULL AND "window" <> 'NONE')),
  ADD CONSTRAINT "Container_growLightHours_check" CHECK ("growLightHours" BETWEEN 1 AND 24);
