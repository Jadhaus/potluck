-- CreateEnum
CREATE TYPE "ClaudeAccess" AS ENUM ('OFF', 'READ', 'CHANGE');

-- AlterTable
ALTER TABLE "Person" ADD COLUMN     "claude" "ClaudeAccess" NOT NULL DEFAULT 'OFF';

-- AlterTable
ALTER TABLE "Placement" ADD COLUMN     "source" "CareSource" NOT NULL DEFAULT 'APP';
