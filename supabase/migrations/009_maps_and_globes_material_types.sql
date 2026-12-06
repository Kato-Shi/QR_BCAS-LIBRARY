-- ============================================================
-- 009: Expand material_type enum to also include Map and Globe
-- alongside Books, Magazines, Journals, Newspapers, Theses, Other.
-- Safe to run multiple times (IF NOT EXISTS).
-- ============================================================

ALTER TYPE material_type ADD VALUE IF NOT EXISTS 'Map';
ALTER TYPE material_type ADD VALUE IF NOT EXISTS 'Globe';
