-- ============================================================
-- 012: Add optional grade_level column to books table so
-- educational materials can be organized by grade level under
-- Learning Resources. Safe to run multiple times (IF NOT EXISTS).
-- ============================================================

ALTER TABLE books
  ADD COLUMN IF NOT EXISTS grade_level TEXT;
