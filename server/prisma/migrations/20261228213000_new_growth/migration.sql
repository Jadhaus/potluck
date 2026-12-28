-- AlterTable
ALTER TABLE "Plant" ADD COLUMN     "growing" BOOLEAN,
ADD COLUMN     "growthOn" DATE;

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "Plant"
  ADD CONSTRAINT "Plant_growth_check" CHECK (("growthOn" IS NULL) = ("growing" IS NULL));
