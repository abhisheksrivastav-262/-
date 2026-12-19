-- READ-ONLY verification for Migration 01650.
-- Run after Migration 016 and after Migration 01650 is applied; before Migration 017.
-- This script contains only SELECTs and read-only catalog inspections.

-- Result set 1: prerequisites and the intended pre-017 schema state.
WITH required_objects(object_type,object_name,expected_before_017) AS (
  VALUES
    ('table','public.profiles','required'),('table','public.user_roles','required'),
    ('table','public.site_page_sections','required'),('table','storage.objects','required'),
    ('table','storage.buckets','required'),('function','auth.uid()','required'),
    ('type','public.app_role','required'),('function','public.is_active_super_admin()','created by 01650'),
    ('table','public.site_image_slots','must still be absent before 017')
), observed AS (
  SELECT r.*,
    CASE r.object_type
      WHEN 'table' THEN to_regclass(r.object_name) IS NOT NULL
      WHEN 'function' THEN to_regprocedure(r.object_name) IS NOT NULL
      WHEN 'type' THEN to_regtype(r.object_name) IS NOT NULL
      ELSE false
    END AS exists_now
  FROM required_objects r
)
SELECT CASE
  WHEN expected_before_017='must still be absent before 017' AND NOT exists_now THEN 'PASS'
  WHEN expected_before_017='must still be absent before 017' AND exists_now THEN 'FAIL'
  WHEN expected_before_017='created by 01650' AND exists_now THEN 'PASS'
  WHEN expected_before_017='created by 01650' AND NOT exists_now THEN 'FAIL'
  WHEN expected_before_017='required' AND exists_now THEN 'PASS'
  ELSE 'FAIL' END AS status,
  object_type,object_name,expected_before_017,exists_now
FROM observed ORDER BY object_type,object_name;

-- Result set 2: active helper definition, owner and required owner permissions.
WITH fn AS (
  SELECT p.oid,p.proowner,p.prosecdef,p.proconfig,p.prosrc,
         pg_get_userbyid(p.proowner) AS owner_name
  FROM pg_proc p WHERE p.oid=to_regprocedure('public.is_active_super_admin()')
)
SELECT CASE
    WHEN fn.oid IS NULL THEN 'FAIL'
    WHEN NOT fn.prosecdef OR NOT (fn.proconfig @> ARRAY['search_path=pg_catalog, public, auth']::text[]) THEN 'FAIL'
    WHEN NOT has_table_privilege(fn.proowner,'public.profiles','SELECT')
      OR NOT has_table_privilege(fn.proowner,'public.user_roles','SELECT')
      OR NOT has_schema_privilege(fn.proowner,'auth','USAGE')
      OR NOT has_function_privilege(fn.proowner,to_regprocedure('auth.uid()'),'EXECUTE')
      OR NOT has_schema_privilege('authenticated','public','USAGE') THEN 'FAIL'
    WHEN EXISTS (SELECT 1 FROM pg_class c JOIN pg_roles r ON r.oid=fn.proowner
      WHERE c.oid IN (to_regclass('public.profiles'),to_regclass('public.user_roles'))
        AND NOT (r.rolsuper OR r.rolbypassrls OR (c.relowner=fn.proowner AND NOT c.relforcerowsecurity))) THEN 'FAIL'
    WHEN btrim(fn.prosrc) IS DISTINCT FROM btrim($expected_helper$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN public.user_roles AS r ON r.user_id = p.id
    WHERE p.id = auth.uid()
      AND p.is_active IS TRUE
      AND p.account_status = 'active'
      AND r.role = 'super_admin'::public.app_role
  )
$expected_helper$) THEN 'FAIL'
    ELSE 'PASS' END AS status,
  'public.is_active_super_admin()' AS function_name,
  fn.owner_name,fn.prosecdef,fn.proconfig,
  has_table_privilege(fn.proowner,'public.profiles','SELECT') AS owner_profiles_select,
  has_table_privilege(fn.proowner,'public.user_roles','SELECT') AS owner_user_roles_select,
  has_schema_privilege(fn.proowner,'auth','USAGE') AS owner_auth_usage,
  has_function_privilege(fn.proowner,to_regprocedure('auth.uid()'),'EXECUTE') AS owner_auth_uid_execute,
  (SELECT relowner=fn.proowner OR (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE oid=fn.proowner)
     FROM pg_class WHERE oid=to_regclass('public.profiles')) AS owner_can_bypass_profiles_rls,
  (SELECT relowner=fn.proowner OR (SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE oid=fn.proowner)
     FROM pg_class WHERE oid=to_regclass('public.user_roles')) AS owner_can_bypass_roles_rls
FROM (SELECT * FROM fn) fn
UNION ALL
SELECT CASE
    WHEN to_regprocedure('public.is_active_super_admin()') IS NULL THEN 'FAIL'
    WHEN NOT has_function_privilege('authenticated',to_regprocedure('public.is_active_super_admin()'),'EXECUTE') THEN 'FAIL'
    WHEN has_function_privilege('anon',to_regprocedure('public.is_active_super_admin()'),'EXECUTE') THEN 'FAIL'
    WHEN EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname NOT IN ('authenticated') AND r.oid<>(SELECT proowner FROM fn) AND NOT r.rolsuper AND has_function_privilege(r.oid,to_regprocedure('public.is_active_super_admin()'),'EXECUTE')) THEN 'FAIL'
    ELSE 'PASS' END,
  'public.is_active_super_admin() ACL',
  (SELECT owner_name FROM fn),NULL::boolean,NULL::text[],NULL::boolean,NULL::boolean,NULL::boolean,NULL::boolean,NULL::boolean,NULL::boolean;

-- Result set 3: helper direct EXECUTE ACL; owner-inherent EXECUTE is not a client grant.
WITH fn AS (
  SELECT p.oid,p.proowner FROM pg_proc p WHERE p.oid=to_regprocedure('public.is_active_super_admin()')
), acl_rows AS (
  SELECT a.grantee,a.privilege_type,a.is_grantable,
    CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS role_name,
    (a.grantee=(SELECT oid FROM pg_roles WHERE rolname='authenticated') AND a.privilege_type='EXECUTE' AND NOT a.is_grantable) AS allowed
  FROM fn CROSS JOIN LATERAL aclexplode(coalesce((SELECT p.proacl FROM pg_proc p WHERE p.oid=fn.oid),acldefault('f',fn.proowner))) a
  WHERE a.grantee<>fn.proowner
)
SELECT CASE WHEN to_regprocedure('public.is_active_super_admin()') IS NULL THEN 'FAIL'
            WHEN EXISTS (SELECT 1 FROM acl_rows WHERE NOT allowed) THEN 'FAIL'
            WHEN NOT EXISTS (SELECT 1 FROM acl_rows WHERE allowed) THEN 'FAIL'
            ELSE 'PASS' END AS status,
       coalesce(role_name,'(no non-owner direct ACL)') AS grantee,
       coalesce(privilege_type,'(none)') AS privilege,
       coalesce(is_grantable,false) AS grant_option,
       coalesce(allowed,false) AS expected_direct_grant
FROM acl_rows
UNION ALL
SELECT CASE WHEN to_regprocedure('public.is_active_super_admin()') IS NULL THEN 'FAIL'
            WHEN EXISTS (SELECT 1 FROM acl_rows WHERE NOT allowed) THEN 'FAIL'
            WHEN NOT EXISTS (SELECT 1 FROM acl_rows WHERE allowed) THEN 'FAIL'
            ELSE 'PASS' END,
       '(ACL summary)', '(authenticated EXECUTE only; no grant option)', false,
       EXISTS (SELECT 1 FROM acl_rows WHERE allowed);

-- Result set 4: expected active-admin management policies and public-read policies.
WITH expected(table_name,public_policy,admin_read,admin_insert,admin_update) AS (
  VALUES
    ('site_page_sections','site_page_sections_public_read','site_page_sections_super_admin_read','site_page_sections_super_admin_insert','site_page_sections_super_admin_update'),
    ('projects','public_projects_read','super_admin_projects_manage_active_read','super_admin_projects_manage_active_insert','super_admin_projects_manage_active_update'),
    ('news','public_news_read','super_admin_news_manage_active_read','super_admin_news_manage_active_insert','super_admin_news_manage_active_update'),
    ('events','public_events_read','super_admin_events_manage_active_read','super_admin_events_manage_active_insert','super_admin_events_manage_active_update'),
    ('photo_albums','public_albums_read','super_admin_albums_manage_active_read','super_admin_albums_manage_active_insert','super_admin_albums_manage_active_update'),
    ('gallery_images','public_gallery_images_read','super_admin_images_manage_active_read','super_admin_images_manage_active_insert','super_admin_images_manage_active_update'),
    ('videos','public_videos_read','super_admin_videos_manage_active_read','super_admin_videos_manage_active_insert','super_admin_videos_manage_active_update'),
    ('awards','public_awards_read','super_admin_awards_manage_active_read','super_admin_awards_manage_active_insert','super_admin_awards_manage_active_update'),
    ('annual_audit_reports','public_reports_read','super_admin_reports_manage_active_read','super_admin_reports_manage_active_insert','super_admin_reports_manage_active_update'),
    ('management_team','public_team_read','super_admin_team_manage_active_read','super_admin_team_manage_active_insert','super_admin_team_manage_active_update'),
    ('homepage_slides','public_slides_read','super_admin_slides_manage_active_read','super_admin_slides_manage_active_insert','super_admin_slides_manage_active_update')
), check_rows AS (
  SELECT e.table_name,e.public_policy,
    (SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name) AS policy_count,
    (SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name
      AND p.policyname IN (e.public_policy,e.admin_read,e.admin_insert,e.admin_update)) AS known_policy_count,
    (SELECT bool_and(p.cmd='SELECT' AND p.permissive='PERMISSIVE' AND p.roles=ARRAY['anon','authenticated']::name[]
       AND p.qual IS NOT NULL AND p.with_check IS NULL)
       FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name AND p.policyname=e.public_policy) AS public_read_shape,
    (SELECT bool_and(
       CASE
         WHEN e.table_name='site_page_sections' THEN regexp_replace(regexp_replace(lower(p.qual),'[[:space:]()]','','g'),'public\.','','g')='publishedandnotarchived'
         WHEN e.table_name='homepage_slides' THEN p.qual ILIKE '%published%' AND p.qual ILIKE '%not%archived%' AND p.qual !~* '(^|[^a-z])or([^a-z]|$)' AND p.qual !~* 'true'
         WHEN e.table_name='gallery_images' THEN p.qual ILIKE '%not%archived%' AND p.qual ILIKE '%photo_albums%' AND p.qual ILIKE '%published%' AND p.qual !~* '(^|[^a-z])or([^a-z]|$)' AND p.qual !~* 'true'
         ELSE p.qual ILIKE '%published%' AND p.qual ILIKE '%not%archived%' AND p.qual !~* '(^|[^a-z])or([^a-z]|$)' AND p.qual !~* 'true'
       END)
       FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name AND p.policyname=e.public_policy) AS public_visibility_shape,
    (SELECT bool_and(regexp_replace(lower(coalesce(p.qual,p.with_check)),'[[:space:]()]','','g')='public.is_active_super_admin')
       FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name
       AND p.policyname IN (e.admin_read,e.admin_insert,e.admin_update)) AS active_helper_used,
    (SELECT bool_and(
       (p.policyname=e.admin_read AND p.cmd='SELECT' AND p.roles=ARRAY['authenticated']::name[] AND p.qual IS NOT NULL AND p.with_check IS NULL)
       OR (p.policyname=e.admin_insert AND p.cmd='INSERT' AND p.roles=ARRAY['authenticated']::name[] AND p.qual IS NULL AND p.with_check IS NOT NULL)
       OR (p.policyname=e.admin_update AND p.cmd='UPDATE' AND p.roles=ARRAY['authenticated']::name[] AND p.qual IS NOT NULL AND p.with_check IS NOT NULL))
       FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name
       AND p.policyname IN (e.admin_read,e.admin_insert,e.admin_update)) AS admin_policy_shape,
    (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass(format('public.%I',e.table_name))) AS rls_shape,
    (SELECT relforcerowsecurity FROM pg_class WHERE oid=to_regclass(format('public.%I',e.table_name))) AS force_rls
  FROM expected e
)
SELECT CASE WHEN policy_count=4 AND known_policy_count=4 AND public_read_shape IS TRUE AND public_visibility_shape IS TRUE
                  AND active_helper_used IS TRUE AND admin_policy_shape IS TRUE AND rls_shape IS TRUE THEN 'PASS' ELSE 'FAIL' END AS status,
       table_name,policy_count,known_policy_count,public_read_shape,public_visibility_shape,active_helper_used,admin_policy_shape,rls_shape,force_rls
FROM check_rows ORDER BY table_name;

-- Result set 5: mirrors Migration 01650's direct ACL and inherited custom-role checks.
WITH targets AS (
  SELECT unnest(ARRAY['public.site_page_sections','public.projects','public.news','public.events','public.photo_albums','public.gallery_images','public.videos','public.awards','public.annual_audit_reports','public.management_team','public.homepage_slides']) AS object_name
), resolved AS (
  SELECT object_name,to_regclass(object_name) AS relation_oid FROM targets
), grant_audit AS (
  SELECT x.object_name,
         string_agg(DISTINCT format('%s:%s%s',coalesce(r.rolname,'PUBLIC'),a.privilege_type,
           CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END),', ' ORDER BY
           format('%s:%s%s',coalesce(r.rolname,'PUBLIC'),a.privilege_type,
           CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END)) AS unexpected_direct
  FROM resolved x
  JOIN pg_class c ON c.oid=x.relation_oid
  CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
  LEFT JOIN pg_roles r ON r.oid=a.grantee
  WHERE a.grantee<>c.relowner
    AND (a.is_grantable
      OR (a.privilege_type='DELETE' AND coalesce(r.rolname,'PUBLIC') NOT IN ('anon','authenticated','service_role'))
      OR coalesce(r.rolname,'PUBLIC') NOT IN ('anon','authenticated','service_role'))
  GROUP BY x.object_name
), inherited_audit AS (
  SELECT x.object_name,
         string_agg(DISTINCT format('%s:%s',r.rolname,p.privilege_type),', ' ORDER BY format('%s:%s',r.rolname,p.privilege_type)) AS unexpected_effective
  FROM resolved x
  JOIN pg_class c ON c.oid=x.relation_oid
  CROSS JOIN pg_roles r
  CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE')) AS p(privilege_type)
  WHERE r.oid<>c.relowner AND NOT r.rolsuper
    AND r.rolname NOT IN ('anon','authenticated','service_role')
    AND has_table_privilege(r.oid,c.oid,p.privilege_type)
  GROUP BY x.object_name
)
SELECT CASE WHEN relation_oid IS NULL THEN 'FAIL'
            WHEN ga.unexpected_direct IS NOT NULL OR ia.unexpected_effective IS NOT NULL THEN 'FAIL'
            WHEN has_table_privilege('anon',relation_oid,'DELETE') OR has_table_privilege('authenticated',relation_oid,'DELETE') THEN 'FAIL'
            WHEN NOT has_table_privilege('anon',relation_oid,'SELECT')
              OR NOT has_table_privilege('authenticated',relation_oid,'SELECT')
              OR NOT has_table_privilege('authenticated',relation_oid,'INSERT')
              OR NOT has_table_privilege('authenticated',relation_oid,'UPDATE')
              OR NOT has_table_privilege('service_role',relation_oid,'SELECT')
              OR NOT has_table_privilege('service_role',relation_oid,'INSERT')
              OR NOT has_table_privilege('service_role',relation_oid,'UPDATE') THEN 'FAIL'
            ELSE 'PASS' END AS status,
       object_name,
       CASE WHEN relation_oid IS NULL THEN NULL ELSE has_table_privilege('anon',relation_oid,'SELECT') END AS anon_select,
       CASE WHEN relation_oid IS NULL THEN NULL ELSE has_table_privilege('authenticated',relation_oid,'INSERT') END AS authenticated_insert,
       CASE WHEN relation_oid IS NULL THEN NULL ELSE has_table_privilege('authenticated',relation_oid,'UPDATE') END AS authenticated_update,
       CASE WHEN relation_oid IS NULL THEN NULL ELSE has_table_privilege('anon',relation_oid,'DELETE') END AS anon_delete,
       CASE WHEN relation_oid IS NULL THEN NULL ELSE has_table_privilege('authenticated',relation_oid,'DELETE') END AS authenticated_delete,
       CASE WHEN relation_oid IS NULL THEN NULL ELSE has_table_privilege('service_role',relation_oid,'DELETE') END AS service_role_delete,
       ga.unexpected_direct,ia.unexpected_effective
FROM resolved
LEFT JOIN grant_audit ga USING (object_name)
LEFT JOIN inherited_audit ia USING (object_name)
ORDER BY object_name;

-- Result set 6: public-media remains public; active upload/update only, no client DELETE.
SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='public-media') THEN 'FAIL'
            WHEN (SELECT public IS NOT TRUE FROM storage.buckets WHERE id='public-media') THEN 'FAIL'
            WHEN (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects')<>3 THEN 'FAIL'
            WHEN NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
                         AND policyname='super_admin_public_media_upload_active' AND cmd='INSERT' AND roles=ARRAY['authenticated']::name[]
                         AND with_check ILIKE '%public-media%' AND with_check ILIKE '%is_active_super_admin%') THEN 'FAIL'
            WHEN NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
                         AND policyname='super_admin_public_media_update_active' AND cmd='UPDATE' AND roles=ARRAY['authenticated']::name[]
                         AND qual ILIKE '%public-media%' AND qual ILIKE '%is_active_super_admin%'
                         AND with_check ILIKE '%public-media%' AND with_check ILIKE '%is_active_super_admin%') THEN 'FAIL'
            WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND cmd='DELETE') THEN 'FAIL'
            WHEN NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
                             AND policyname='public_media_read' AND cmd='SELECT' AND roles @> ARRAY['anon','authenticated']::name[]
                             AND qual ILIKE '%bucket_id%' AND qual ILIKE '%public-media%') THEN 'FAIL'
            WHEN has_table_privilege('anon','storage.objects','DELETE') OR has_table_privilege('authenticated','storage.objects','DELETE') THEN 'FAIL'
            WHEN NOT has_table_privilege('anon','storage.objects','SELECT')
              OR NOT has_table_privilege('authenticated','storage.objects','SELECT')
              OR NOT has_table_privilege('authenticated','storage.objects','INSERT')
              OR NOT has_table_privilege('authenticated','storage.objects','UPDATE')
              OR NOT has_table_privilege('service_role','storage.objects','INSERT')
              OR NOT has_table_privilege('service_role','storage.objects','UPDATE') THEN 'FAIL'
            ELSE 'PASS' END AS status,
       'public-media'::text AS bucket_id,
       (SELECT b.public FROM storage.buckets b WHERE b.id='public-media') AS bucket_is_public,
       (SELECT count(*) FROM pg_policies p WHERE p.schemaname='storage' AND p.tablename='objects') AS storage_object_policy_count,
       (SELECT string_agg(p.policyname,', ' ORDER BY p.policyname) FROM pg_policies p WHERE p.schemaname='storage' AND p.tablename='objects') AS policies
FROM (VALUES (1)) AS one_row(dummy);

-- Result set 7: Migration 017 readiness snapshot. This is not a claim of live readiness.
WITH columns_expected(table_name,column_name) AS (
  VALUES
    ('projects','image_alt'),('projects','image_alt_en'),('news','image_alt'),('news','image_alt_en'),
    ('events','image_alt'),('events','image_alt_en'),('photo_albums','image_alt'),('photo_albums','image_alt_en'),
    ('gallery_images','image_alt'),('gallery_images','image_alt_en'),('videos','image_alt'),('videos','image_alt_en'),
    ('awards','image_alt'),('awards','image_alt_en'),('awards','preview_image_path'),('awards','preview_image_alt'),('awards','preview_image_alt_en'),
    ('annual_audit_reports','image_alt'),('annual_audit_reports','image_alt_en'),('annual_audit_reports','preview_image_path'),('annual_audit_reports','preview_image_alt'),('annual_audit_reports','preview_image_alt_en'),
    ('homepage_slides','image_alt'),('homepage_slides','image_alt_en'),('management_team','image_alt'),('management_team','image_alt_en'),
    ('site_page_sections','image_alt'),('site_page_sections','image_alt_en')
), seen AS (
  SELECT e.table_name,e.column_name,a.atttypid::regtype::text AS data_type
  FROM columns_expected e
  LEFT JOIN pg_attribute a ON a.attrelid=to_regclass(format('public.%I',e.table_name)) AND a.attname=e.column_name AND NOT a.attisdropped
)
SELECT CASE WHEN data_type IS NULL THEN 'REVIEW'
            WHEN data_type='text' THEN 'PASS'
            ELSE 'FAIL' END AS status,
       format('public.%I.%I',table_name,column_name) AS object_name,
       coalesce(data_type,'NOT CREATED YET; Migration 017 adds this column') AS observed
FROM seen ORDER BY table_name,column_name;
