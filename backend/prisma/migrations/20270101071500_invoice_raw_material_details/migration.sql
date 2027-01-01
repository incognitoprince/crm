-- Strictly additive, idempotent migration. Zero existing rows are modified or deleted.
ALTER TABLE "Invoice"
  ADD COLUMN IF NOT EXISTS "rawMaterialDetails" TEXT;
