-- CreateEnum
CREATE TYPE "ReadingKind" AS ENUM ('TEMPERATURE', 'HUMIDITY');

-- CreateEnum
CREATE TYPE "AirLevel" AS ENUM ('LOW', 'HIGH');

-- CreateTable
CREATE TABLE "RoomSensor" (
    "locationId" TEXT NOT NULL,
    "kind" "ReadingKind" NOT NULL,
    "sensorId" TEXT NOT NULL,
    "now" DOUBLE PRECISION,
    "average" DOUBLE PRECISION,
    "low" DOUBLE PRECISION,
    "level" "AirLevel",
    "readAt" TIMESTAMP(3),

    CONSTRAINT "RoomSensor_pkey" PRIMARY KEY ("locationId","kind")
);

-- AddForeignKey
ALTER TABLE "RoomSensor" ADD CONSTRAINT "RoomSensor_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;
