ALTER TABLE apps ADD COLUMN delivery_mode TEXT NOT NULL DEFAULT 'testing'
  CHECK (delivery_mode IN ('testing', 'stores'));
