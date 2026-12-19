BEGIN;

CREATE TABLE public.site_page_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_slug text NOT NULL CHECK (page_slug IN ('home', 'about')),
  title text NOT NULL,
  title_en text,
  body text,
  body_en text,
  image_path text,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  published boolean NOT NULL DEFAULT true,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX site_page_sections_public_order_idx
  ON public.site_page_sections (page_slug, sort_order, created_at DESC)
  WHERE published AND NOT archived;

ALTER TABLE public.site_page_sections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.site_page_sections FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.site_page_sections TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.site_page_sections TO authenticated;
GRANT ALL ON TABLE public.site_page_sections TO service_role;

CREATE POLICY site_page_sections_public_read
  ON public.site_page_sections
  FOR SELECT
  TO anon, authenticated
  USING (published AND NOT archived);

CREATE POLICY site_page_sections_super_admin_manage
  ON public.site_page_sections
  FOR ALL
  TO authenticated
  USING (public.has_role(ARRAY['super_admin']::public.app_role[]))
  WITH CHECK (public.has_role(ARRAY['super_admin']::public.app_role[]));

COMMIT;
