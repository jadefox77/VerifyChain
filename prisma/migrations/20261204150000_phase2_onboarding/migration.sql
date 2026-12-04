-- Phase 2: email sign-up, status emails, pilot batches, lot number, contact requests.
-- Additive only. Safe to run more than once.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailSignupAt" TIMESTAMP(3);

ALTER TABLE "Manufacturer" ADD COLUMN IF NOT EXISTS "usageWarnedMonth" TEXT;

ALTER TABLE "Batch" ADD COLUMN IF NOT EXISTS "lotNumber" TEXT;
ALTER TABLE "Batch" ADD COLUMN IF NOT EXISTS "isPilot" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "ContactRequest" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "company" TEXT,
    "phone" TEXT,
    "industry" TEXT,
    "unitsPerMonth" TEXT,
    "message" TEXT NOT NULL,
    "handled" BOOLEAN NOT NULL DEFAULT false,
    "handledAt" TIMESTAMP(3),
    "handledBy" TEXT,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContactRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ContactRequest_handled_createdAt_idx" ON "ContactRequest"("handled", "createdAt");
