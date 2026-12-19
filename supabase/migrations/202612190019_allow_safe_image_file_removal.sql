BEGIN;

-- Permit a managed image-only row to be archived after its object is removed.
-- Existing image references and stored objects are not changed by this migration.
DO $$
BEGIN
  IF to_regclass('public.site_image_slots') IS NULL OR to_regclass('public.gallery_images') IS NULL THEN
    RAISE EXCEPTION 'Migration 017 tables site_image_slots and gallery_images are required before image-removal support.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.site_image_slots'::regclass AND attname = 'image_path'
      AND atttypid = 'text'::regtype AND attnotnull AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'public.gallery_images'::regclass AND attname = 'file_path'
      AND atttypid = 'text'::regtype AND attnotnull AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Required image path columns are missing or differ from the reviewed schema.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute WHERE attrelid = 'public.site_image_slots'::regclass
      AND attname = 'archived' AND atttypid = 'boolean'::regtype AND attnotnull AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute WHERE attrelid = 'public.site_image_slots'::regclass
      AND attname = 'published' AND atttypid = 'boolean'::regtype AND attnotnull AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute WHERE attrelid = 'public.gallery_images'::regclass
      AND attname = 'archived' AND atttypid = 'boolean'::regtype AND attnotnull AND NOT attisdropped
  ) THEN
    RAISE EXCEPTION 'Archive/publish state columns required for image removal are missing or incompatible.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid IN ('public.site_image_slots'::regclass, 'public.gallery_images'::regclass)
      AND conname IN ('site_image_slots_image_removal_state_ck', 'gallery_images_file_removal_state_ck')
  ) THEN
    RAISE EXCEPTION 'An image-removal constraint name already exists; inspect before applying this migration.';
  END IF;
END;
$$;

ALTER TABLE public.site_image_slots ALTER COLUMN image_path DROP NOT NULL;
ALTER TABLE public.gallery_images ALTER COLUMN file_path DROP NOT NULL;

ALTER TABLE public.site_image_slots
  ADD CONSTRAINT site_image_slots_image_removal_state_ck
  CHECK (image_path IS NOT NULL OR (archived IS TRUE AND published IS FALSE));
ALTER TABLE public.gallery_images
  ADD CONSTRAINT gallery_images_file_removal_state_ck
  CHECK (file_path IS NOT NULL OR archived IS TRUE);

COMMIT;
