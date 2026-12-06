-- ============================================================
-- 011: Reusable library shelf locations with separated sections
-- Stores standing shelves and their ordered sections so staff can
-- pick consistent shelf locations when cataloging materials.
-- ============================================================

CREATE TABLE IF NOT EXISTS shelf_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shelves JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE shelf_locations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'shelf_locations' AND policyname = 'Allow public read shelf_locations'
  ) THEN
    CREATE POLICY "Allow public read shelf_locations"
      ON shelf_locations FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'shelf_locations' AND policyname = 'Allow public insert shelf_locations'
  ) THEN
    CREATE POLICY "Allow public insert shelf_locations"
      ON shelf_locations FOR INSERT
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'shelf_locations' AND policyname = 'Allow public update shelf_locations'
  ) THEN
    CREATE POLICY "Allow public update shelf_locations"
      ON shelf_locations FOR UPDATE
      USING (true);
  END IF;
END $$;
