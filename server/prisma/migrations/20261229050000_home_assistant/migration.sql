-- AlterEnum
ALTER TYPE "CareSource" ADD VALUE 'HOME_ASSISTANT';

-- CreateTable
CREATE TABLE "ListItem" (
    "id" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "job" TEXT NOT NULL,
    "tickedOn" DATE,
    "careId" TEXT,

    CONSTRAINT "ListItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ListItem_targetId_job_key" ON "ListItem"("targetId", "job");
