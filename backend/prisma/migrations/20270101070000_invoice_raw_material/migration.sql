-- Strictly additive, idempotent migration. Zero existing rows are modified or deleted.
ALTER TABLE "Invoice"
  ADD COLUMN IF NOT EXISTS "rawMaterialImagePath" TEXT,
  ADD COLUMN IF NOT EXISTS "rawMaterialPriceFils" INTEGER;
