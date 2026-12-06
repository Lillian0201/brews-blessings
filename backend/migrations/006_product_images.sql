-- Add the product image field to databases created before it was part of the
-- product table. Existing products keep a NULL value and use the POS fallback.
BEGIN;

ALTER TABLE product ADD COLUMN IF NOT EXISTS productimage TEXT;

COMMIT;
