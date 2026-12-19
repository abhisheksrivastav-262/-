BEGIN;

-- Migration 014 created this table for home/about. Extend its page allowlist so
-- other existing static public routes can have additive, page-specific sections.
-- Existing rows, policies, grants, RLS, and content tables are left unchanged.
ALTER TABLE public.site_page_sections
  DROP CONSTRAINT IF EXISTS site_page_sections_page_slug_check;

ALTER TABLE public.site_page_sections
  DROP CONSTRAINT IF EXISTS site_page_sections_page_slug_allowed_check;

ALTER TABLE public.site_page_sections
  ADD CONSTRAINT site_page_sections_page_slug_allowed_check
  CHECK (page_slug IN (
    'home', 'about',
    'mission-vision', 'objectives', 'structure', 'welfare',
    'timely-justice', 'membership', 'join', 'activities', 'donate', 'contact'
  ));

COMMIT;
