-- Phase 0: per-company factory scanner keys, and optional non-NAFDAC approvals.
-- Additive only. Safe to run more than once.

-- AlterTable
ALTER TABLE "Manufacturer" ADD COLUMN IF NOT EXISTS "otherApprovals" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "FactoryKey" (
    "id" TEXT NOT NULL,
    "manufacturerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,

    CONSTRAINT "FactoryKey_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FactoryKey_keyId_key" ON "FactoryKey"("keyId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FactoryKey_manufacturerId_idx" ON "FactoryKey"("manufacturerId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FactoryKey_manufacturerId_fkey') THEN
    ALTER TABLE "FactoryKey" ADD CONSTRAINT "FactoryKey_manufacturerId_fkey"
      FOREIGN KEY ("manufacturerId") REFERENCES "Manufacturer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
