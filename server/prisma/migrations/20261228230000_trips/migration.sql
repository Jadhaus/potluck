-- CreateTable
CREATE TABLE "Trip" (
    "id" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- Rules Prisma can't describe in schema.prisma.

ALTER TABLE "Trip"
  ADD CONSTRAINT "Trip_days_check" CHECK ("endsOn" > "startsOn");
