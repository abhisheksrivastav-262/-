BEGIN;

-- Apply after migrations 014-016 and before 017. This additive security
-- correction changes policies/grants only: it does not alter content rows,
-- Storage objects, bucket visibility, or the permanent-delete feature.

DO $$
DECLARE
  v_name text;
  v_rel oid;
  v_owner oid;
  v_executor oid;
  v_executor_super boolean;
  v_bypass boolean;
  v_rls boolean;
  v_force boolean;
  v_count integer;
  v_unexpected text;
  v_policy record;
BEGIN
  IF to_regrole('anon') IS NULL OR to_regrole('authenticated') IS NULL OR to_regrole('service_role') IS NULL THEN
    RAISE EXCEPTION 'Supabase anon, authenticated, and service_role roles are required.';
  END IF;

  IF to_regclass('public.site_image_slots') IS NOT NULL THEN
    RAISE EXCEPTION 'site_image_slots already exists. This pre-017 correction is intended to run before Migration 017; review the schema and do not continue automatically.';
  END IF;
  IF to_regprocedure('public.is_active_super_admin()') IS NOT NULL THEN
    RAISE EXCEPTION 'public.is_active_super_admin() already exists. Review its owner, body and ACL before applying this one-time migration.';
  END IF;
  IF to_regclass('storage.objects') IS NULL OR to_regclass('storage.buckets') IS NULL
     OR to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Required Supabase Auth or Storage objects are missing.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='public-media' AND public IS TRUE) THEN
    RAISE EXCEPTION 'Expected public-media bucket is absent or not public; this migration does not change bucket visibility.';
  END IF;

  SELECT oid, rolsuper, (rolsuper OR rolbypassrls) INTO v_executor, v_executor_super, v_bypass
  FROM pg_roles WHERE rolname=current_user;
  IF v_executor IS NULL OR NOT has_schema_privilege(current_user,'public','CREATE')
     OR NOT has_schema_privilege(current_user,'auth','USAGE')
     OR NOT has_function_privilege(current_user,to_regprocedure('auth.uid()'),'EXECUTE')
     OR NOT has_schema_privilege('authenticated','public','USAGE') THEN
    RAISE EXCEPTION 'Migration executor lacks the required role, schema, or auth.uid() privileges.';
  END IF;

  IF to_regclass('public.profiles') IS NULL OR to_regclass('public.user_roles') IS NULL
     OR to_regclass('public.site_page_sections') IS NULL THEN
    RAISE EXCEPTION 'Required public authorization or site_page_sections table is missing; apply prerequisites first.';
  END IF;
  IF to_regtype('public.app_role') IS NULL THEN
    RAISE EXCEPTION 'Required public.app_role type is missing.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.profiles') AND attname='id' AND atttypid='uuid'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.profiles') AND attname='is_active' AND atttypid='boolean'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.profiles') AND attname='account_status' AND atttypid='text'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.user_roles') AND attname='user_id' AND atttypid='uuid'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.user_roles') AND attname='role' AND atttypid='public.app_role'::regtype AND NOT attisdropped) THEN
    RAISE EXCEPTION 'profiles/user_roles authorization columns do not match the required schema.';
  END IF;

  -- A SECURITY DEFINER helper owned by the migration executor must be able
  -- to see profiles and user_roles despite RLS. Never weaken either table.
  FOREACH v_name IN ARRAY ARRAY['profiles','user_roles'] LOOP
    v_rel := to_regclass(format('public.%I',v_name));
    SELECT relowner,relrowsecurity,relforcerowsecurity INTO v_owner,v_rls,v_force
    FROM pg_class WHERE oid=v_rel;
    IF v_owner IS NULL OR NOT v_rls OR NOT has_table_privilege(current_user,v_rel,'SELECT')
       OR (NOT v_bypass AND (v_owner<>v_executor OR v_force)) THEN
      RAISE EXCEPTION 'Executor cannot safely read public.% under its current RLS/ownership configuration.',v_name;
    END IF;
  END LOOP;

  -- Require the exact pre-correction policy inventory from migrations 003,
  -- 006 and 014. Unknown or permissive extra policies fail closed.
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='site_page_sections')<>2
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='site_page_sections' AND policyname='site_page_sections_public_read' AND cmd='SELECT' AND permissive='PERMISSIVE' AND roles=ARRAY['anon','authenticated']::name[] AND regexp_replace(regexp_replace(lower(qual),'[[:space:]()]','','g'),'public\.','','g')='publishedandnotarchived' AND with_check IS NULL)
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='site_page_sections' AND policyname='site_page_sections_super_admin_manage' AND cmd='ALL' AND roles=ARRAY['authenticated']::name[] AND qual ILIKE '%has_role%' AND qual ILIKE '%super_admin%' AND qual !~* '(^|[^a-z0-9_])admin([^a-z0-9_]|$)' AND qual !~* '(^|[^a-z])or([^a-z]|$)' AND qual !~* 'true' AND with_check ILIKE '%has_role%' AND with_check ILIKE '%super_admin%' AND with_check !~* '(^|[^a-z0-9_])admin([^a-z0-9_]|$)' AND with_check !~* '(^|[^a-z])or([^a-z]|$)' AND with_check !~* 'true') THEN
    RAISE EXCEPTION 'site_page_sections RLS policy inventory differs from Migration 014; inspect before correction.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid=to_regclass('public.site_page_sections') AND NOT relrowsecurity) THEN
    RAISE EXCEPTION 'site_page_sections RLS must remain enabled.';
  END IF;

  FOR v_policy IN SELECT * FROM (VALUES
    ('projects','public_projects_read','super_admin_projects_manage'),
    ('news','public_news_read','super_admin_news_manage'),
    ('events','public_events_read','super_admin_events_manage'),
    ('photo_albums','public_albums_read','super_admin_albums_manage'),
    ('gallery_images','public_gallery_images_read','super_admin_images_manage'),
    ('videos','public_videos_read','super_admin_videos_manage'),
    ('awards','public_awards_read','super_admin_awards_manage'),
    ('annual_audit_reports','public_reports_read','super_admin_reports_manage'),
    ('management_team','public_team_read','super_admin_team_manage'),
    ('homepage_slides','public_slides_read','super_admin_slides_manage')
  ) AS expected(table_name,public_policy,admin_policy) LOOP
    SELECT count(*) INTO v_count FROM pg_policies WHERE schemaname='public' AND tablename=v_policy.table_name;
    IF v_count<>2
       OR NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=v_policy.table_name AND p.policyname=v_policy.public_policy AND p.cmd='SELECT' AND p.permissive='PERMISSIVE' AND p.roles=ARRAY['anon','authenticated']::name[] AND p.with_check IS NULL AND p.qual IS NOT NULL)
       OR NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=v_policy.table_name AND p.policyname=v_policy.admin_policy AND p.cmd='ALL' AND p.permissive='PERMISSIVE' AND p.roles=ARRAY['authenticated']::name[] AND p.qual ILIKE '%has_role%' AND p.qual ILIKE '%super_admin%' AND p.qual !~* '(^|[^a-z0-9_])admin([^a-z0-9_]|$)' AND p.qual !~* '(^|[^a-z])or([^a-z]|$)' AND p.qual !~* 'true' AND p.with_check ILIKE '%has_role%' AND p.with_check ILIKE '%super_admin%' AND p.with_check !~* '(^|[^a-z0-9_])admin([^a-z0-9_]|$)' AND p.with_check !~* '(^|[^a-z])or([^a-z]|$)' AND p.with_check !~* 'true') THEN
      RAISE EXCEPTION 'RLS policy names, commands, roles or definitions differ from the reviewed Migration 006 baseline on public.%.',v_policy.table_name;
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_policies p
      WHERE p.schemaname='public' AND p.tablename=v_policy.table_name AND p.policyname=v_policy.public_policy
        AND (p.qual IS NULL OR p.qual ILIKE '%true%' OR p.qual ~* '(^|[^a-z])or([^a-z]|$)'
          OR (v_policy.table_name='homepage_slides' AND p.qual !~* 'published')
          OR (v_policy.table_name NOT IN ('homepage_slides','gallery_images') AND (p.qual !~* 'published' OR p.qual !~* 'not[[:space:]]+archived'))
          OR (v_policy.table_name='gallery_images' AND (p.qual !~* 'photo_albums' OR p.qual !~* 'published' OR p.qual !~* 'not[[:space:]]+archived')))
    ) THEN RAISE EXCEPTION 'Public read predicate is not the reviewed published/non-archived filter on public.%.',v_policy.table_name; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid=to_regclass(format('public.%I',v_policy.table_name)) AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'RLS state on public.% differs from the reviewed baseline.',v_policy.table_name;
    END IF;
    v_rel := to_regclass(format('public.%I',v_policy.table_name));
    IF NOT has_table_privilege('anon',v_rel,'SELECT')
       OR NOT has_table_privilege('authenticated',v_rel,'SELECT')
       OR NOT has_table_privilege('authenticated',v_rel,'INSERT')
       OR NOT has_table_privilege('authenticated',v_rel,'UPDATE')
       OR NOT has_table_privilege('service_role',v_rel,'SELECT')
       OR NOT has_table_privilege('service_role',v_rel,'INSERT')
       OR NOT has_table_privilege('service_role',v_rel,'UPDATE') THEN
      RAISE EXCEPTION 'Required existing anon/authenticated/service_role privileges are missing on public.%. No GRANT is performed by this migration.',v_policy.table_name;
    END IF;
  END LOOP;

  IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects')<>4
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='public_media_read' AND cmd='SELECT' AND permissive='PERMISSIVE' AND roles=ARRAY['anon','authenticated']::name[] AND with_check IS NULL AND regexp_replace(regexp_replace(lower(qual),'[[:space:]()]','','g'),'public\.','','g')='bucket_id=''public-media''::text')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='super_admin_public_media_upload' AND cmd='INSERT' AND permissive='PERMISSIVE' AND roles=ARRAY['authenticated']::name[] AND qual IS NULL AND regexp_replace(regexp_replace(lower(with_check),'[[:space:]()]','','g'),'public\.','','g')='bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role[]]')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='super_admin_public_media_update' AND cmd='UPDATE' AND permissive='PERMISSIVE' AND roles=ARRAY['authenticated']::name[] AND regexp_replace(regexp_replace(lower(qual),'[[:space:]()]','','g'),'public\.','','g')='bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role[]]' AND regexp_replace(regexp_replace(lower(with_check),'[[:space:]()]','','g'),'public\.','','g')='bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role[]]')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='super_admin_public_media_delete' AND cmd='DELETE' AND permissive='PERMISSIVE' AND roles=ARRAY['authenticated']::name[] AND with_check IS NULL AND regexp_replace(regexp_replace(lower(qual),'[[:space:]()]','','g'),'public\.','','g')='bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role[]]') THEN
    RAISE EXCEPTION 'Storage policies differ from the reviewed Migration 008 public-media baseline.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity) THEN
    RAISE EXCEPTION 'storage.objects RLS must remain enabled.';
  END IF;
  IF NOT has_table_privilege('anon','storage.objects','SELECT')
     OR NOT has_table_privilege('authenticated','storage.objects','SELECT')
     OR NOT has_table_privilege('authenticated','storage.objects','INSERT')
     OR NOT has_table_privilege('authenticated','storage.objects','UPDATE')
     OR NOT has_table_privilege('service_role','storage.objects','INSERT')
     OR NOT has_table_privilege('service_role','storage.objects','UPDATE') THEN
    RAISE EXCEPTION 'Existing Storage table privileges do not support public reads and authenticated active-admin upload/update. No GRANT is performed by this migration.';
  END IF;

  -- DDL requires ownership (or superuser), not inherited table privileges.
  IF NOT v_executor_super THEN
    FOREACH v_name IN ARRAY ARRAY['site_page_sections','projects','news','events','photo_albums','gallery_images','videos','awards','annual_audit_reports','management_team','homepage_slides'] LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=to_regclass(format('public.%I',v_name)) AND relowner=v_executor) THEN
        RAISE EXCEPTION 'Executor is not the actual owner of public.%; inherited privileges or role membership are not treated as table ownership.',v_name;
      END IF;
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relowner=v_executor) THEN
      RAISE EXCEPTION 'Executor is not the actual storage.objects owner; inherited privileges or role membership are not treated as ownership.';
    END IF;
  END IF;

  -- Do not silently revoke grants to roles outside the reviewed Supabase
  -- client/service identities. PUBLIC/client DELETE is intentionally removed.
  SELECT string_agg(DISTINCT coalesce(r.rolname,'PUBLIC')||':'||acl.privilege_type,', ')
  INTO v_unexpected
  FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) acl
  LEFT JOIN pg_roles r ON r.oid=acl.grantee
  WHERE c.oid IN (SELECT to_regclass(format('public.%I',x)) FROM unnest(ARRAY['site_page_sections','projects','news','events','photo_albums','gallery_images','videos','awards','annual_audit_reports','management_team','homepage_slides']) x)
    AND acl.grantee<>c.relowner
    AND (acl.is_grantable OR (acl.privilege_type='DELETE' AND coalesce(r.rolname,'PUBLIC') NOT IN ('anon','authenticated','service_role'))
      OR coalesce(r.rolname,'PUBLIC') NOT IN ('anon','authenticated','service_role'));
  IF v_unexpected IS NOT NULL THEN RAISE EXCEPTION 'Unexpected direct CMS table grants require review: %',v_unexpected; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles r
    JOIN pg_class c ON c.oid IN (
      SELECT to_regclass(format('public.%I',x))
      FROM unnest(ARRAY['site_page_sections','projects','news','events','photo_albums','gallery_images','videos','awards','annual_audit_reports','management_team','homepage_slides']) x
    )
    WHERE r.oid<>c.relowner AND NOT r.rolsuper
      AND r.rolname NOT IN ('anon','authenticated','service_role')
      AND (has_table_privilege(r.oid,c.oid,'SELECT') OR has_table_privilege(r.oid,c.oid,'INSERT')
        OR has_table_privilege(r.oid,c.oid,'UPDATE') OR has_table_privilege(r.oid,c.oid,'DELETE'))
  ) THEN RAISE EXCEPTION 'A custom role inherits effective CMS table privileges; inspect role memberships/grants before applying.'; END IF;

  -- Fail closed if the new helper policy names already exist on any target.
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname LIKE '%_active_%') THEN
    RAISE EXCEPTION 'Active-policy names already exist; inspect them before applying this one-time migration.';
  END IF;
END;
$$;

CREATE FUNCTION public.is_active_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN public.user_roles AS r ON r.user_id = p.id
    WHERE p.id = auth.uid()
      AND p.is_active IS TRUE
      AND p.account_status = 'active'
      AND r.role = 'super_admin'::public.app_role
  )
$$;
REVOKE ALL ON FUNCTION public.is_active_super_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_super_admin() TO authenticated;

DO $$
DECLARE
  v_owner oid;
  v_fn oid := to_regprocedure('public.is_active_super_admin()');
  v_bad text;
BEGIN
  SELECT proowner INTO v_owner FROM pg_proc WHERE oid=v_fn;
  IF NOT has_function_privilege('authenticated',v_fn,'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated must execute the active Super Admin policy helper.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid=v_fn AND a.privilege_type='EXECUTE' AND a.grantee<>p.proowner
      AND (a.grantee<>(SELECT oid FROM pg_roles WHERE rolname='authenticated') OR a.is_grantable)
  ) THEN RAISE EXCEPTION 'Unexpected direct helper EXECUTE grant or grant option.'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles r WHERE r.oid<>v_owner AND r.rolname<>'authenticated' AND NOT r.rolsuper
      AND has_function_privilege(r.oid,v_fn,'EXECUTE')
  ) THEN RAISE EXCEPTION 'An unexpected role inherits EXECUTE on public.is_active_super_admin().'; END IF;
END;
$$;

DROP POLICY site_page_sections_super_admin_manage ON public.site_page_sections;
CREATE POLICY site_page_sections_super_admin_read ON public.site_page_sections FOR SELECT TO authenticated USING (public.is_active_super_admin());
CREATE POLICY site_page_sections_super_admin_insert ON public.site_page_sections FOR INSERT TO authenticated WITH CHECK (public.is_active_super_admin());
CREATE POLICY site_page_sections_super_admin_update ON public.site_page_sections FOR UPDATE TO authenticated USING (public.is_active_super_admin()) WITH CHECK (public.is_active_super_admin());
REVOKE DELETE ON TABLE public.site_page_sections FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_table text;
  v_public_policy text;
  v_admin_policy text;
BEGIN
  FOR v_table,v_public_policy,v_admin_policy IN
    SELECT * FROM (VALUES
      ('projects','public_projects_read','super_admin_projects_manage'),
      ('news','public_news_read','super_admin_news_manage'),
      ('events','public_events_read','super_admin_events_manage'),
      ('photo_albums','public_albums_read','super_admin_albums_manage'),
      ('gallery_images','public_gallery_images_read','super_admin_images_manage'),
      ('videos','public_videos_read','super_admin_videos_manage'),
      ('awards','public_awards_read','super_admin_awards_manage'),
      ('annual_audit_reports','public_reports_read','super_admin_reports_manage'),
      ('management_team','public_team_read','super_admin_team_manage'),
      ('homepage_slides','public_slides_read','super_admin_slides_manage')
    ) AS expected(table_name,public_policy,admin_policy)
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I',v_admin_policy,v_table);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_active_super_admin())',v_admin_policy||'_active_read',v_table);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_active_super_admin())',v_admin_policy||'_active_insert',v_table);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.is_active_super_admin()) WITH CHECK (public.is_active_super_admin())',v_admin_policy||'_active_update',v_table);
    EXECUTE format('REVOKE DELETE ON TABLE public.%I FROM PUBLIC, anon, authenticated',v_table);
  END LOOP;
END;
$$;

-- Do not expose archived homepage slides through authenticated direct reads.
DROP POLICY public_slides_read ON public.homepage_slides;
CREATE POLICY public_slides_read ON public.homepage_slides FOR SELECT TO anon, authenticated
  USING (published AND NOT archived);

-- Keep the public bucket and public read policy intact. Replace role-only
-- upload/update with active-account checks. No client DELETE policy is created;
-- permanent file deletion remains disabled. No Storage object is changed.
DROP POLICY super_admin_public_media_upload ON storage.objects;
DROP POLICY super_admin_public_media_update ON storage.objects;
DROP POLICY super_admin_public_media_delete ON storage.objects;
CREATE POLICY super_admin_public_media_upload_active ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id='public-media' AND public.is_active_super_admin());
CREATE POLICY super_admin_public_media_update_active ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id='public-media' AND public.is_active_super_admin())
  WITH CHECK (bucket_id='public-media' AND public.is_active_super_admin());
REVOKE DELETE ON TABLE storage.objects FROM PUBLIC, anon, authenticated;

COMMIT;
