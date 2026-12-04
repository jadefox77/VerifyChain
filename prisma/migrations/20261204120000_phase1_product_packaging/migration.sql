-- Phase 1: what carries a product's codes, and where the hidden code is.
-- Additive only. Safe to run more than once.

-- AlterTable
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "packagingType" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "hiddenCodeHint" TEXT;

-- Fill packaging for products made before this change, from the old fixed
-- category list, so their shoppers keep instructions that fit. Products with
-- any other category stay empty and get neutral "pack" wording until the
-- brand sets their packaging on the Products page.
UPDATE "Product" SET "packagingType" = 'bottle'
  WHERE "packagingType" IS NULL AND "category" IN ('Beer', 'Water', 'Soft Drink', 'Energy Drink', 'Juice');
UPDATE "Product" SET "packagingType" = 'sachet_pouch'
  WHERE "packagingType" IS NULL AND "category" IN ('Sachet', 'Pouch');
UPDATE "Product" SET "packagingType" = 'can_tin'
  WHERE "packagingType" IS NULL AND "category" = 'Can';
UPDATE "Product" SET "packagingType" = 'box_carton'
  WHERE "packagingType" IS NULL AND "category" = 'Carton';
