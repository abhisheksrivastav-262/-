BEGIN;

-- Add only metadata columns; existing image paths and public state are retained.
DO $$
DECLARE
  v_table text;
  v_column text;
  v_executor oid;
  v_executor_super boolean;
  v_executor_bypass boolean;
  v_table_owner oid;
  v_force_rls boolean;
  v_helper_owner oid;
  v_helper_bypass boolean;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'projects','news','events','photo_albums','gallery_images','videos',
    'awards','annual_audit_reports','homepage_slides','management_team','site_page_sections'
  ] LOOP
    IF to_regclass(format('public.%I', v_table)) IS NULL THEN
      RAISE EXCEPTION 'Required image-bearing table public.% is missing.', v_table;
    END IF;
    FOREACH v_column IN ARRAY ARRAY['image_alt','image_alt_en'] LOOP
      IF EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = to_regclass(format('public.%I', v_table))
          AND attname = v_column AND NOT attisdropped AND atttypid <> 'text'::regtype
      ) THEN
        RAISE EXCEPTION 'Existing public.%.% has an unexpected type.', v_table, v_column;
      END IF;
    END LOOP;
  END LOOP;
  FOREACH v_table IN ARRAY ARRAY['awards','annual_audit_reports'] LOOP
    FOREACH v_column IN ARRAY ARRAY['preview_image_path','preview_image_alt','preview_image_alt_en'] LOOP
      IF EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = to_regclass(format('public.%I', v_table))
          AND attname = v_column AND NOT attisdropped AND atttypid <> 'text'::regtype
      ) THEN
        RAISE EXCEPTION 'Existing public.%.% has an unexpected type.', v_table, v_column;
      END IF;
    END LOOP;
  END LOOP;
  IF to_regclass('public.site_image_slots') IS NOT NULL THEN
    RAISE EXCEPTION 'public.site_image_slots already exists; inspect it before applying this migration.';
  END IF;
  IF to_regclass('public.profiles') IS NULL OR to_regclass('public.user_roles') IS NULL
     OR to_regclass('auth.users') IS NULL OR to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Active Super Admin authorization prerequisites are missing.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='is_active' AND atttypid='boolean'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='account_status' AND atttypid='text'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='id' AND atttypid='uuid'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.user_roles'::regclass AND attname='user_id' AND atttypid='uuid'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.user_roles'::regclass AND attname='role' AND atttypid='public.app_role'::regtype AND NOT attisdropped) THEN
    RAISE EXCEPTION 'Active Super Admin authorization columns do not match the existing schema.';
  END IF;
  IF NOT has_table_privilege(current_user,'public.profiles','SELECT')
     OR NOT has_table_privilege(current_user,'public.user_roles','SELECT')
     OR NOT has_schema_privilege(current_user,'auth','USAGE')
     OR NOT has_function_privilege(current_user,to_regprocedure('auth.uid()'),'EXECUTE') THEN
    RAISE EXCEPTION 'Migration executor cannot safely create the active Super Admin authorization function.';
  END IF;
  SELECT oid, rolsuper, (rolsuper OR rolbypassrls) INTO v_executor,v_executor_super,v_executor_bypass FROM pg_roles WHERE rolname=current_user;
  IF NOT has_schema_privilege(current_user,'public','CREATE') THEN
    RAISE EXCEPTION 'Migration executor lacks CREATE on public for image metadata/table/index/policy creation.';
  END IF;
  FOREACH v_table IN ARRAY ARRAY[
    'projects','news','events','photo_albums','gallery_images','videos','awards',
    'annual_audit_reports','homepage_slides','management_team','site_page_sections'
  ] LOOP
    SELECT relowner INTO v_table_owner FROM pg_class WHERE oid=to_regclass(format('public.%I',v_table));
    IF NOT v_executor_super AND v_table_owner<>v_executor THEN
      RAISE EXCEPTION 'Migration executor is not the actual owner of public.%; inherited privileges or role membership are not ALTER TABLE authority.',v_table;
    END IF;
  END LOOP;
  FOREACH v_table IN ARRAY ARRAY['profiles','user_roles'] LOOP
    SELECT relowner,relforcerowsecurity INTO v_table_owner,v_force_rls FROM pg_class WHERE oid=to_regclass(format('public.%I',v_table));
    IF NOT v_executor_bypass AND (v_table_owner<>v_executor OR v_force_rls) THEN
      RAISE EXCEPTION 'Migration executor cannot safely inspect RLS-protected public.% for the authorization function.',v_table;
    END IF;
  END LOOP;
  IF to_regprocedure('public.is_active_super_admin()') IS NULL THEN
    RAISE EXCEPTION 'Apply and verify Migration 01650 active_image_manager_security before Migration 017.';
  END IF;
  SELECT proowner INTO v_helper_owner FROM pg_proc WHERE oid=to_regprocedure('public.is_active_super_admin()');
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.is_active_super_admin()')
    AND p.prosecdef
    AND p.proconfig @> ARRAY['search_path=pg_catalog, public, auth']::text[]
    AND btrim(p.prosrc)=btrim($expected$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN public.user_roles AS r ON r.user_id = p.id
    WHERE p.id = auth.uid()
      AND p.is_active IS TRUE
      AND p.account_status = 'active'
      AND r.role = 'super_admin'::public.app_role
  )
$expected$)) THEN
    RAISE EXCEPTION 'The active Super Admin helper is absent or differs from Migration 01650.';
  END IF;
  SELECT rolsuper OR rolbypassrls INTO v_helper_bypass FROM pg_roles WHERE oid=v_helper_owner;
  IF NOT has_table_privilege(v_helper_owner,'public.profiles','SELECT')
     OR NOT has_table_privilege(v_helper_owner,'public.user_roles','SELECT')
     OR NOT has_schema_privilege(v_helper_owner,'auth','USAGE')
     OR NOT has_function_privilege(v_helper_owner,to_regprocedure('auth.uid()'),'EXECUTE') THEN
    RAISE EXCEPTION 'Active Super Admin helper owner lacks required read/auth privileges.';
  END IF;
  FOREACH v_table IN ARRAY ARRAY['profiles','user_roles'] LOOP
    SELECT relowner,relforcerowsecurity INTO v_table_owner,v_force_rls FROM pg_class WHERE oid=to_regclass(format('public.%I',v_table));
    IF NOT v_helper_bypass AND (v_table_owner<>v_helper_owner OR v_force_rls) THEN
      RAISE EXCEPTION 'Active Super Admin helper owner cannot bypass RLS safely on public.%.',v_table;
    END IF;
  END LOOP;
  IF NOT has_function_privilege('authenticated',to_regprocedure('public.is_active_super_admin()'),'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must be able to evaluate active image policies.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid=to_regprocedure('public.is_active_super_admin()') AND a.privilege_type='EXECUTE' AND a.grantee<>p.proowner
      AND (a.grantee<>(SELECT oid FROM pg_roles WHERE rolname='authenticated') OR a.is_grantable)
  ) THEN RAISE EXCEPTION 'Unexpected direct helper EXECUTE grant or grant option exists.'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles r
    WHERE r.oid<>v_helper_owner AND r.rolname<>'authenticated' AND NOT r.rolsuper
      AND has_function_privilege(r.oid,to_regprocedure('public.is_active_super_admin()'),'EXECUTE')
  ) THEN RAISE EXCEPTION 'An unexpected role inherits helper EXECUTE.'; END IF;
END;
$$;

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.news ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.news ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.photo_albums ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.photo_albums ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.gallery_images ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.gallery_images ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.videos ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.videos ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.awards ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.awards ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.awards ADD COLUMN IF NOT EXISTS preview_image_path text;
ALTER TABLE public.awards ADD COLUMN IF NOT EXISTS preview_image_alt text;
ALTER TABLE public.awards ADD COLUMN IF NOT EXISTS preview_image_alt_en text;
ALTER TABLE public.annual_audit_reports ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.annual_audit_reports ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.annual_audit_reports ADD COLUMN IF NOT EXISTS preview_image_path text;
ALTER TABLE public.annual_audit_reports ADD COLUMN IF NOT EXISTS preview_image_alt text;
ALTER TABLE public.annual_audit_reports ADD COLUMN IF NOT EXISTS preview_image_alt_en text;
ALTER TABLE public.homepage_slides ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.homepage_slides ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.management_team ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.management_team ADD COLUMN IF NOT EXISTS image_alt_en text;
ALTER TABLE public.site_page_sections ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.site_page_sections ADD COLUMN IF NOT EXISTS image_alt_en text;

-- Migration 0165 creates the locked-down helper before this feature migration.
-- Do not replace it or broaden its ACL here.

CREATE TABLE public.site_image_slots (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  slot_key text NOT NULL UNIQUE CHECK (slot_key ~ '^[a-z0-9][a-z0-9_-]{1,80}$'),
  page_slug text NOT NULL CHECK (page_slug IN (
    'shared','home','about','mission-vision','objectives','structure','welfare',
    'timely-justice','activities','membership','join','leadership','projects',
    'news','videos','notices','events','gallery','reports','awards','donate','contact','members','verify'
  )),
  section_key text NOT NULL CHECK (length(section_key) BETWEEN 1 AND 80),
  title text NOT NULL,
  title_en text,
  alt_text text NOT NULL DEFAULT '',
  alt_text_en text,
  caption text,
  caption_en text,
  image_path text NOT NULL CHECK (image_path ~ '^(https://[^[:space:]"<>]+|/[A-Za-z0-9_./-]+|[A-Za-z0-9_-]+/[A-Za-z0-9_./-]+)$'),
  credit_text text,
  credit_url text CHECK (credit_url IS NULL OR credit_url ~ '^https://[^[:space:]"<>]+$'),
  license_text text,
  license_url text CHECK (license_url IS NULL OR license_url ~ '^https://[^[:space:]"<>]+$'),
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  published boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX site_image_slots_public_page_order_idx
  ON public.site_image_slots (page_slug, section_key, sort_order, created_at DESC)
  WHERE published AND NOT archived;
CREATE INDEX site_image_slots_path_idx ON public.site_image_slots (image_path);

ALTER TABLE public.site_image_slots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.site_image_slots FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.site_image_slots FROM service_role;
GRANT SELECT ON TABLE public.site_image_slots TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.site_image_slots TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.site_image_slots TO service_role;

CREATE POLICY site_image_slots_public_read
  ON public.site_image_slots FOR SELECT TO anon, authenticated
  USING (published AND NOT archived);
CREATE POLICY site_image_slots_super_admin_read
  ON public.site_image_slots FOR SELECT TO authenticated
  USING (public.is_active_super_admin());
CREATE POLICY site_image_slots_super_admin_insert
  ON public.site_image_slots FOR INSERT TO authenticated
  WITH CHECK (public.is_active_super_admin());
CREATE POLICY site_image_slots_super_admin_update
  ON public.site_image_slots FOR UPDATE TO authenticated
  USING (public.is_active_super_admin())
  WITH CHECK (public.is_active_super_admin());

-- Audit the grants after the table exists (the earlier draft incorrectly
-- attempted to inspect site_image_slots before CREATE TABLE).
DO $$
DECLARE
  v_bad_acl text;
  v_owner oid;
  v_helper oid := to_regprocedure('public.is_active_super_admin()')::oid;
BEGIN
  SELECT relowner INTO v_owner FROM pg_class WHERE oid='public.site_image_slots'::regclass;
  SELECT string_agg(DISTINCT coalesce(r.rolname,'PUBLIC')||':'||a.privilege_type,', ')
  INTO v_bad_acl
  FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
  LEFT JOIN pg_roles r ON r.oid=a.grantee
  WHERE c.oid='public.site_image_slots'::regclass AND a.grantee<>c.relowner
    AND (a.is_grantable
      OR (coalesce(r.rolname,'PUBLIC')='anon' AND a.privilege_type<>'SELECT')
      OR (coalesce(r.rolname,'PUBLIC') IN ('authenticated','service_role') AND a.privilege_type NOT IN ('SELECT','INSERT','UPDATE'))
      OR coalesce(r.rolname,'PUBLIC') NOT IN ('anon','authenticated','service_role'));
  IF v_bad_acl IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected direct grants exist on public.site_image_slots: %',v_bad_acl;
  END IF;
  IF NOT has_table_privilege('anon','public.site_image_slots','SELECT')
     OR NOT has_table_privilege('authenticated','public.site_image_slots','SELECT')
     OR NOT has_table_privilege('authenticated','public.site_image_slots','INSERT')
     OR NOT has_table_privilege('authenticated','public.site_image_slots','UPDATE')
     OR NOT has_table_privilege('service_role','public.site_image_slots','SELECT')
     OR NOT has_table_privilege('service_role','public.site_image_slots','INSERT')
     OR NOT has_table_privilege('service_role','public.site_image_slots','UPDATE') THEN
    RAISE EXCEPTION 'Required public/authenticated/service_role image slot privileges are missing.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles r
    WHERE r.oid<>v_owner AND NOT r.rolsuper
      AND r.rolname NOT IN ('anon','authenticated','service_role')
      AND (has_table_privilege(r.oid,'public.site_image_slots','SELECT')
        OR has_table_privilege(r.oid,'public.site_image_slots','INSERT')
        OR has_table_privilege(r.oid,'public.site_image_slots','UPDATE')
        OR has_table_privilege(r.oid,'public.site_image_slots','DELETE'))
  ) THEN RAISE EXCEPTION 'An unexpected role has effective table access to public.site_image_slots.'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid=v_helper AND a.privilege_type='EXECUTE' AND a.grantee<>p.proowner
      AND (a.grantee<>(SELECT oid FROM pg_roles WHERE rolname='authenticated') OR a.is_grantable)
  ) THEN RAISE EXCEPTION 'Unexpected direct helper EXECUTE grant exists.'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles r JOIN pg_proc p ON p.oid=v_helper
    WHERE r.oid<>p.proowner AND r.rolname<>'authenticated' AND NOT r.rolsuper
      AND has_function_privilege(r.oid,v_helper,'EXECUTE')
  ) THEN RAISE EXCEPTION 'An unexpected role inherits EXECUTE on public.is_active_super_admin().' ; END IF;
END;
$$;

-- Seed slots pointing at the existing local images. ON CONFLICT preserves any
-- previously curated slot and no image file is copied, replaced, or deleted.
INSERT INTO public.site_image_slots
  (slot_key,page_slug,section_key,title,title_en,alt_text,alt_text_en,image_path,credit_text,credit_url,license_text,license_url,sort_order,published)
VALUES
  ('header_logo','shared','header','समिति का आधिकारिक लोगो','Official Samiti logo','अखिल भारतीय वैदिक धर्म संरक्षक समिति का आधिकारिक लोगो','Official logo of Akhil Bharatiya Vaidik Dharm Sanrakshak Samiti','/images/abvds-logo.png',NULL,NULL,NULL,NULL,0,true),
  ('footer_logo','shared','footer','समिति का आधिकारिक लोगो','Official Samiti logo','अखिल भारतीय वैदिक धर्म संरक्षक समिति का आधिकारिक लोगो','Official logo of Akhil Bharatiya Vaidik Dharm Sanrakshak Samiti','/images/abvds-logo.png',NULL,NULL,NULL,NULL,0,true),
  ('verification_logo','verify','brand','समिति का आधिकारिक लोगो','Official Samiti logo','समिति का आधिकारिक लोगो','Official Samiti logo','/images/abvds-logo.png',NULL,NULL,NULL,NULL,0,true),
  ('favicon','shared','brand','वेबसाइट ब्राउज़र आइकन','Website browser icon','समिति का आधिकारिक चिह्न','Official Samiti mark','/images/abvds-logo.png',NULL,NULL,NULL,NULL,0,true),
  ('home_hero','home','hero','मुखपृष्ठ मुख्य बैनर','Home hero banner','समयबद्ध न्याय जनजागरण का मुख्य बैनर','Timely justice public-awareness hero banner','/images/timely-justice-banner.jpg',NULL,NULL,NULL,NULL,0,true),
  ('home_strip_temple','home','representative','बृहदीश्वर मंदिर प्रतिनिधि दृश्य','Brihadisvara Temple representative image','तंजावुर स्थित बृहदीश्वर मंदिर की स्थापत्य धरोहर','Architectural heritage of Brihadisvara Temple, Thanjavur','/images/brihadisvara-temple.jpg','Rathipriya Mohankumar','https://commons.wikimedia.org/wiki/File:Brihadisvara_Temple_back_view_2024.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',0,true),
  ('home_strip_volunteers','home','representative','स्वयंसेवा प्रतिनिधि दृश्य','Volunteering representative image','ऋषिकेश में स्वयंसेवकों का समूह','Volunteers in Rishikesh','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',1,true),
  ('home_strip_ramappa','home','representative','रामप्पा मंदिर प्रतिनिधि दृश्य','Ramappa Temple representative image','तेलंगाना के पालमपेट स्थित रामप्पा मंदिर','Ramappa Temple in Palampet, Telangana','/images/ramappa-temple.jpg','Ms Sarah Welch','https://commons.wikimedia.org/wiki/File:13th_century_Ramappa_temple,_Rudresvara,_Palampet_Telangana_India_-_110.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',2,true),
  ('gallery_rep_temple','gallery','representative','बृहदीश्वर मंदिर प्रतिनिधि दृश्य','Brihadisvara Temple representative image','तंजावुर स्थित बृहदीश्वर मंदिर की स्थापत्य धरोहर','Architectural heritage of Brihadisvara Temple, Thanjavur','/images/brihadisvara-temple.jpg','Rathipriya Mohankumar','https://commons.wikimedia.org/wiki/File:Brihadisvara_Temple_back_view_2024.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',0,true),
  ('gallery_rep_volunteers','gallery','representative','स्वयंसेवा प्रतिनिधि दृश्य','Volunteering representative image','ऋषिकेश में स्वयंसेवकों का समूह','Volunteers in Rishikesh','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',1,true),
  ('gallery_rep_ramappa','gallery','representative','रामप्पा मंदिर प्रतिनिधि दृश्य','Ramappa Temple representative image','तेलंगाना के पालमपेट स्थित रामप्पा मंदिर','Ramappa Temple in Palampet, Telangana','/images/ramappa-temple.jpg','Ms Sarah Welch','https://commons.wikimedia.org/wiki/File:13th_century_Ramappa_temple,_Rudresvara,_Palampet_Telangana_India_-_110.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',2,true),
  ('gallery_rep_kumbh','gallery','representative','कुंभ सेवा प्रतिनिधि दृश्य','Kumbh service representative image','प्रयागराज कुंभ 2019 में सेवा के लिए चुने गए स्वयंसेवक','Volunteers selected for service at Prayagraj Kumbh 2019','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',3,true),
  ('news_rep_kumbh','news','representative','कुंभ सेवा प्रतिनिधि दृश्य','Kumbh service representative image','प्रयागराज कुंभ 2019 में सेवा के लिए चुने गए स्वयंसेवक','Volunteers selected for service at Prayagraj Kumbh 2019','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true),
  ('news_rep_volunteers','news','representative','स्वयंसेवा प्रतिनिधि दृश्य','Volunteering representative image','ऋषिकेश में स्वयंसेवकों का समूह','Volunteers in Rishikesh','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',1,true),
  ('news_rep_temple','news','representative','बृहदीश्वर मंदिर प्रतिनिधि दृश्य','Brihadisvara Temple representative image','तंजावुर स्थित बृहदीश्वर मंदिर की स्थापत्य धरोहर','Architectural heritage of Brihadisvara Temple, Thanjavur','/images/brihadisvara-temple.jpg','Rathipriya Mohankumar','https://commons.wikimedia.org/wiki/File:Brihadisvara_Temple_back_view_2024.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',2,true),
  ('workarea_kumbh','projects','work-area','कुंभ सेवा प्रतिनिधि दृश्य','Kumbh service representative image','प्रयागराज कुंभ 2019 में सेवा के लिए चुने गए स्वयंसेवक','Volunteers selected for service at Prayagraj Kumbh 2019','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true),
  ('workarea_volunteers','projects','work-area','समुदाय सेवा प्रतिनिधि दृश्य','Community service representative image','ऋषिकेश में स्वयंसेवा का प्रतिनिधि दृश्य','Representative image of community volunteering in Rishikesh','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',1,true),
  ('workarea_temple','projects','work-area','सांस्कृतिक विरासत प्रतिनिधि दृश्य','Cultural heritage representative image','तंजावुर स्थित बृहदीश्वर मंदिर','Brihadisvara Temple, Thanjavur','/images/brihadisvara-temple.jpg','Rathipriya Mohankumar','https://commons.wikimedia.org/wiki/File:Brihadisvara_Temple_back_view_2024.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',2,true),
  ('banner_about','about','banner','परिचय पेज बैनर','About page banner','भारतीय स्थापत्य धरोहर का प्रतिनिधि दृश्य','Representative image of Indian architectural heritage','/images/brihadisvara-temple.jpg','Rathipriya Mohankumar','https://commons.wikimedia.org/wiki/File:Brihadisvara_Temple_back_view_2024.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',0,true),
  ('banner_mission_vision','mission-vision','banner','मिशन एवं विजन बैनर','Mission and vision banner','रामप्पा मंदिर का सांस्कृतिक विरासत दृश्य','Cultural heritage view of Ramappa Temple','/images/ramappa-temple.jpg','Ms Sarah Welch','https://commons.wikimedia.org/wiki/File:13th_century_Ramappa_temple,_Rudresvara,_Palampet_Telangana_India_-_110.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',0,true),
  ('banner_objectives','objectives','banner','उद्देश्य पेज बैनर','Objectives page banner','भारतीय स्थापत्य धरोहर का प्रतिनिधि दृश्य','Representative image of Indian architectural heritage','/images/brihadisvara-temple.jpg','Rathipriya Mohankumar','https://commons.wikimedia.org/wiki/File:Brihadisvara_Temple_back_view_2024.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',0,true),
  ('banner_structure','structure','banner','संगठन संरचना बैनर','Organization structure banner','स्वयंसेवकों के समूह का प्रतिनिधि दृश्य','Representative image of a volunteer group','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true),
  ('banner_welfare','welfare','banner','समाज सेवा बैनर','Welfare page banner','स्वयंसेवा का प्रतिनिधि दृश्य','Representative image of volunteering','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true),
  ('banner_timely_justice','timely-justice','banner','समयबद्ध न्याय बैनर','Timely justice banner','समयबद्ध न्याय और जनजागरण का बैनर','Timely justice and public-awareness banner','/images/timely-justice-banner.jpg',NULL,NULL,NULL,NULL,0,true),
  ('banner_activities','activities','banner','गतिविधियाँ बैनर','Activities banner','प्रयागराज कुंभ सेवा का प्रतिनिधि दृश्य','Representative image of service at Prayagraj Kumbh','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true),
  ('banner_membership','membership','banner','सदस्यता जानकारी बैनर','Membership information banner','स्वयंसेवा का प्रतिनिधि दृश्य','Representative image of volunteering','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true),
  ('banner_join','join','banner','सदस्यता आवेदन बैनर','Membership application banner','स्वयंसेवा का प्रतिनिधि दृश्य','Representative image of volunteering','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true),
  ('banner_projects','projects','banner','परियोजना पेज बैनर','Projects page banner','स्वयंसेवा का प्रतिनिधि दृश्य','Representative image of volunteering','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true),
  ('banner_news','news','banner','समाचार पेज बैनर','News page banner','प्रयागराज कुंभ सेवा का प्रतिनिधि दृश्य','Representative image of service at Prayagraj Kumbh','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true),
  ('banner_videos','videos','banner','वीडियो पेज बैनर','Videos page banner','प्रयागराज कुंभ सेवा का प्रतिनिधि दृश्य','Representative image of service at Prayagraj Kumbh','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true),
  ('banner_notices','notices','banner','सूचना पेज बैनर','Notices page banner','प्रयागराज कुंभ सेवा का प्रतिनिधि दृश्य','Representative image of service at Prayagraj Kumbh','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true),
  ('banner_events','events','banner','कार्यक्रम पेज बैनर','Events page banner','प्रयागराज कुंभ सेवा का प्रतिनिधि दृश्य','Representative image of service at Prayagraj Kumbh','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true)
  ,('banner_leadership','leadership','banner','प्रबंधन टीम पेज बैनर','Leadership page banner','ऋषिकेश में स्वयंसेवकों का प्रतिनिधि दृश्य','Representative image of volunteers in Rishikesh','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true)
  ,('banner_gallery','gallery','banner','फोटो गैलरी पेज बैनर','Photo gallery page banner','प्रयागराज कुंभ सेवा का प्रतिनिधि दृश्य','Representative image of service at Prayagraj Kumbh','/images/kumbh-seva-illustrative.jpg','Balone21','https://commons.wikimedia.org/wiki/File:2019_Jan_18_-_Prayagraj_Kumbh_Mela_-_Kumbh_Seva_Mitra_at_Sangam.jpg','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',0,true)
  ,('banner_reports','reports','banner','रिपोर्ट पेज बैनर','Reports page banner','भारतीय स्थापत्य धरोहर का प्रतिनिधि दृश्य','Representative image of Indian architectural heritage','/images/brihadisvara-temple.jpg','Rathipriya Mohankumar','https://commons.wikimedia.org/wiki/File:Brihadisvara_Temple_back_view_2024.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',0,true)
  ,('banner_awards','awards','banner','सम्मान पेज बैनर','Awards page banner','रामप्पा मंदिर का सांस्कृतिक विरासत दृश्य','Cultural heritage view of Ramappa Temple','/images/ramappa-temple.jpg','Ms Sarah Welch','https://commons.wikimedia.org/wiki/File:13th_century_Ramappa_temple,_Rudresvara,_Palampet_Telangana_India_-_110.jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/',0,true)
  ,('banner_donate','donate','banner','सहयोग पेज बैनर','Support page banner','ऋषिकेश में स्वयंसेवकों का प्रतिनिधि दृश्य','Representative image of volunteers in Rishikesh','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true)
  ,('banner_contact','contact','banner','संपर्क पेज बैनर','Contact page banner','ऋषिकेश में स्वयंसेवकों का प्रतिनिधि दृश्य','Representative image of volunteers in Rishikesh','/images/community-service-illustrative.jpg','Volunteers4india','https://commons.wikimedia.org/wiki/File:Volunteers_in_Rishikesh,_India.JPG','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/',0,true)
  ,('banner_members','members','banner','सदस्य सूची पेज बैनर','Member directory page banner','समिति का समयबद्ध न्याय और जनजागरण बैनर','Samiti public awareness banner','/images/timely-justice-banner.jpg',NULL,NULL,NULL,NULL,0,true)
ON CONFLICT (slot_key) DO NOTHING;

COMMIT;
