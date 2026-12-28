-- AlterTable
ALTER TABLE "Container" ADD COLUMN     "recipeId" TEXT;

-- CreateTable
CREATE TABLE "SoilRecipe" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mix" "SoilMix" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SoilRecipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SoilRecipePart" (
    "recipeId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "parts" INTEGER NOT NULL,

    CONSTRAINT "SoilRecipePart_pkey" PRIMARY KEY ("recipeId","position")
);

-- CreateIndex
CREATE UNIQUE INDEX "SoilRecipe_name_key" ON "SoilRecipe"("name");

-- CreateIndex
CREATE INDEX "Container_recipeId_idx" ON "Container"("recipeId");

-- AddForeignKey
ALTER TABLE "Container" ADD CONSTRAINT "Container_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "SoilRecipe"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SoilRecipePart" ADD CONSTRAINT "SoilRecipePart_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "SoilRecipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "SoilRecipePart"
  ADD CONSTRAINT "SoilRecipePart_parts_check" CHECK ("parts" > 0);

-- A recipe always says how fast it dries, so its pots know too.
ALTER TABLE "Container"
  ADD CONSTRAINT "Container_recipeId_check" CHECK ("recipeId" IS NULL OR "soilMix" IS NOT NULL);
