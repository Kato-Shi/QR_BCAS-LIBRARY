-- ============================================================
-- 010: Add cover_image_url column to books table so librarians
-- can upload and store front cover images for library materials.
-- Safe to run multiple times (IF NOT EXISTS).
-- ============================================================

ALTER TABLE books
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT;
