-- Photo of the courier receipt, kept as proof of shipping.
-- The API also adds this column by itself on startup if it is missing (see _ensure_schema).
ALTER TABLE transactions ADD COLUMN shipping_receipt_url VARCHAR(500) NULL AFTER courier_name;
