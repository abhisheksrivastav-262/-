BEGIN;

-- Add optional, manually reviewed English copy for public CMS content.
-- Existing Hindi text, visibility settings, and records remain unchanged.
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS description_en text,
  ADD COLUMN IF NOT EXISTS category_en text,
  ADD COLUMN IF NOT EXISTS location_en text;

ALTER TABLE public.news
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS body_en text;

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS description_en text,
  ADD COLUMN IF NOT EXISTS location_en text;

ALTER TABLE public.photo_albums
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS description_en text;

ALTER TABLE public.gallery_images
  ADD COLUMN IF NOT EXISTS caption_en text;

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS description_en text,
  ADD COLUMN IF NOT EXISTS category_en text;

ALTER TABLE public.awards
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS issuer_en text,
  ADD COLUMN IF NOT EXISTS description_en text;

ALTER TABLE public.annual_audit_reports
  ADD COLUMN IF NOT EXISTS title_en text;

ALTER TABLE public.homepage_slides
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS subtitle_en text;

ALTER TABLE public.management_team
  ADD COLUMN IF NOT EXISTS designation_en text,
  ADD COLUMN IF NOT EXISTS biography_en text;

COMMIT;
