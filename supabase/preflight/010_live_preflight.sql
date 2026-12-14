-- ABVDS Migration 010 live preflight
-- READ ONLY: run only in Supabase SQL Editor for inspection. This file uses
-- SELECT and PostgreSQL catalog inspection only. It does not create, alter,
-- grant, revoke, insert, update, delete, or call application RPCs.
--
-- Run every applicable result set in order. If Result Set 1 reports
-- storage.buckets or storage.objects missing, skip Result Set 10 because it
-- directly reads those Storage relations. If public.membership_applications
-- or public.members is missing, skip Result Set 13 because it reads their
-- rows directly. Result Set 1's missing-object FAILs remain blockers.

-- Result Set 1: relation prerequisites. Missing relations are explicit FAILs.
WITH expected(schema_name, relation_name, purpose) AS (
  VALUES
    ('public','membership_applications','Migration 010 alters and reads this table'),
    ('public','members','Migration 010 adds member consent fields and assigns requested numbers'),
    ('public','profiles','Existing approval RPC updates the invited member profile'),
    ('public','user_roles','Existing approval RPC validates and assigns member roles'),
    ('public','organizational_units','Existing approval RPC validates the selected unit'),
    ('public','designations','Existing approval RPC validates the selected designation'),
    ('public','activity_logs','Existing approval RPC records the approval'),
    ('public','membership_number_seq','Migration 007 approval trigger allocates a number'),
    ('auth','users','Existing approval RPC validates applicant email'),
    ('storage','buckets','Application photo bucket metadata'),
    ('storage','objects','Application photo storage security and grants')
)
SELECT CASE WHEN c.oid IS NULL THEN 'FAIL' ELSE 'PASS' END AS status,
       e.schema_name || '.' || e.relation_name AS object_name,
       CASE WHEN c.oid IS NULL THEN 'MISSING' ELSE c.relkind::text END AS observed,
       e.purpose
FROM expected e
LEFT JOIN pg_namespace n ON n.nspname=e.schema_name
LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.relation_name
UNION ALL
SELECT CASE WHEN r.oid IS NULL THEN 'FAIL' ELSE 'PASS' END,
       'role:'||expected_role,
       CASE WHEN r.oid IS NULL THEN 'MISSING' ELSE 'rolbypassrls='||r.rolbypassrls::text||'; rolsuper='||r.rolsuper::text END,
       'Required Supabase API role'
FROM (VALUES('anon'),('authenticated'),('service_role')) req(expected_role)
LEFT JOIN pg_roles r ON r.rolname=req.expected_role
ORDER BY 2;

-- Result Set 2: all table columns referenced by Migration 010 and the
-- approval RPC it invokes. New Migration 010 columns are expected ADDITIVE
-- when absent; base workflow columns are required before Migration 010.
WITH expected(schema_name, table_name, column_name, phase) AS (
  VALUES
    ('public','membership_applications','id','BASE'),
    ('public','membership_applications','status','BASE'),
    ('public','membership_applications','approval_stage','BASE'),
    ('public','membership_applications','assigned_unit_id','BASE'),
    ('public','membership_applications','full_name','BASE'),
    ('public','membership_applications','parent_name','BASE'),
    ('public','membership_applications','date_of_birth','BASE'),
    ('public','membership_applications','gender','BASE'),
    ('public','membership_applications','occupation','BASE'),
    ('public','membership_applications','education','BASE'),
    ('public','membership_applications','mobile','BASE'),
    ('public','membership_applications','email','BASE'),
    ('public','membership_applications','state','BASE'),
    ('public','membership_applications','district','BASE'),
    ('public','membership_applications','tehsil','BASE'),
    ('public','membership_applications','block','BASE'),
    ('public','membership_applications','address_line1','BASE'),
    ('public','membership_applications','address_line2','BASE'),
    ('public','membership_applications','pincode','BASE'),
    ('public','membership_applications','referrer_name','BASE'),
    ('public','membership_applications','referrer_member_no','BASE'),
    ('public','membership_applications','photo_path','BASE'),
    ('public','membership_applications','photo_mime_type','BASE'),
    ('public','membership_applications','declaration_accepted','BASE'),
    ('public','membership_applications','message','BASE'),
    ('public','membership_applications','reviewed_by','BASE'),
    ('public','membership_applications','reviewed_at','BASE'),
    ('public','membership_applications','final_reviewed_by','BASE'),
    ('public','membership_applications','final_reviewed_at','BASE'),
    ('public','membership_applications','requested_membership_no','ADDITIVE'),
    ('public','membership_applications','public_directory_consent','ADDITIVE'),
    ('public','membership_applications','public_photo_consent','ADDITIVE'),
    ('public','members','id','BASE'),
    ('public','members','user_id','BASE'),
    ('public','members','unit_id','BASE'),
    ('public','members','designation_id','BASE'),
    ('public','members','full_name','BASE'),
    ('public','members','mobile','BASE'),
    ('public','members','email','BASE'),
    ('public','members','state','BASE'),
    ('public','members','district','BASE'),
    ('public','members','parent_name','BASE'),
    ('public','members','date_of_birth','BASE'),
    ('public','members','gender','BASE'),
    ('public','members','occupation','BASE'),
    ('public','members','education','BASE'),
    ('public','members','address_line1','BASE'),
    ('public','members','address_line2','BASE'),
    ('public','members','tehsil','BASE'),
    ('public','members','block','BASE'),
    ('public','members','pincode','BASE'),
    ('public','members','referrer_name','BASE'),
    ('public','members','referrer_member_no','BASE'),
    ('public','members','photo_path','BASE'),
    ('public','members','status','BASE'),
    ('public','members','approved_at','BASE'),
    ('public','members','membership_no','BASE'),
    ('public','members','public_directory_consent','ADDITIVE'),
    ('public','members','public_directory','ADDITIVE'),
    ('public','members','public_photo_consent','ADDITIVE'),
    ('public','members','public_photo','BASE'),
    ('public','profiles','id','BASE'),
    ('public','profiles','full_name','BASE'),
    ('public','profiles','mobile','BASE'),
    ('public','profiles','org_unit_id','BASE'),
    ('public','profiles','designation_id','BASE'),
    ('public','profiles','state','BASE'),
    ('public','profiles','district','BASE'),
    ('public','profiles','tehsil','BASE'),
    ('public','profiles','block','BASE'),
    ('public','profiles','is_active','BASE'),
    ('public','profiles','account_status','BASE'),
    ('public','user_roles','user_id','BASE'),
    ('public','user_roles','role','BASE'),
    ('public','organizational_units','id','BASE'),
    ('public','organizational_units','parent_id','BASE'),
    ('public','organizational_units','active','BASE'),
    ('public','designations','id','BASE'),
    ('public','designations','active','BASE'),
    ('public','activity_logs','actor_id','BASE'),
    ('public','activity_logs','target_user_id','BASE'),
    ('public','activity_logs','target_application_id','BASE'),
    ('public','activity_logs','org_unit_id','BASE'),
    ('public','activity_logs','action','BASE'),
    ('public','activity_logs','entity_type','BASE'),
    ('public','activity_logs','entity_id','BASE'),
    ('public','activity_logs','details','BASE'),
    ('auth','users','id','BASE'),
    ('auth','users','email','BASE')
), rels AS (
  SELECT e.*,to_regclass(format('%I.%I',e.schema_name,e.table_name)) AS relid
  FROM expected e
)
SELECT CASE
         WHEN r.relid IS NULL THEN 'FAIL'
         WHEN a.attnum IS NOT NULL THEN 'PASS'
         WHEN r.phase='ADDITIVE' THEN 'REVIEW'
         ELSE 'FAIL'
       END AS status,
       r.schema_name || '.' || r.table_name || '.' || r.column_name AS object_name,
       CASE WHEN a.attnum IS NULL THEN 'MISSING' ELSE format_type(a.atttypid,a.atttypmod) END AS observed,
       CASE WHEN r.phase='ADDITIVE' THEN 'Expected to be added by Migration 010'
            ELSE 'Required by the existing approval workflow and Migration 010' END AS interpretation
FROM rels r
LEFT JOIN pg_attribute a ON a.attrelid=r.relid AND a.attname=r.column_name
                        AND a.attnum>0 AND NOT a.attisdropped
ORDER BY r.schema_name,r.table_name,r.column_name;

-- Result Set 3: types/defaults/nullability of every column Migration 010 adds.
-- An absent column is safe additive state; a same-name incompatible column is FAIL.
WITH expected(schema_name,table_name,column_name,type_name,expected_not_null,default_kind) AS (
  VALUES
    ('public','membership_applications','requested_membership_no','text',false,'none'),
    ('public','membership_applications','public_directory_consent','boolean',true,'false'),
    ('public','membership_applications','public_photo_consent','boolean',true,'false'),
    ('public','members','public_directory_consent','boolean',true,'false'),
    ('public','members','public_directory','boolean',true,'false'),
    ('public','members','public_photo_consent','boolean',true,'false')
), cols AS (
  SELECT e.*,c.oid AS rel_oid,a.attnum,a.atttypid,a.attnotnull,
         pg_get_expr(d.adbin,d.adrelid) AS default_expr
  FROM expected e
  LEFT JOIN pg_class c ON c.oid=to_regclass(format('%I.%I',e.schema_name,e.table_name))
  LEFT JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname=e.column_name
                          AND a.attnum>0 AND NOT a.attisdropped
  LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
)
SELECT CASE
         WHEN rel_oid IS NULL THEN 'FAIL'
         WHEN attnum IS NULL THEN 'PASS'
         WHEN format_type(atttypid,NULL)<>type_name THEN 'FAIL'
         WHEN attnotnull IS DISTINCT FROM expected_not_null THEN 'FAIL'
         WHEN default_kind='false' AND lower(coalesce(default_expr,'')) NOT IN ('false','false::boolean') THEN 'FAIL'
         WHEN default_kind='none' AND default_expr IS NOT NULL THEN 'FAIL'
         ELSE 'PASS'
       END AS status,
       schema_name || '.' || table_name || '.' || column_name AS object_name,
       CASE WHEN rel_oid IS NULL THEN 'TABLE MISSING'
            WHEN attnum IS NULL THEN 'ABSENT: additive' ELSE format_type(atttypid,NULL) END AS observed_type,
       CASE WHEN rel_oid IS NULL THEN 'Required base relation is missing'
            WHEN attnum IS NULL THEN 'Migration 010 will add this field'
            ELSE 'not_null='||attnotnull::text||'; default='||coalesce(default_expr,'<none>') END AS observed_definition,
       type_name||'; not_null='||expected_not_null::text||'; default='||default_kind AS expected
FROM cols
ORDER BY schema_name,table_name,column_name;

-- Result Set 4: exact wrapper and required legacy approval RPC definitions.
-- The wrapper is absent before Migration 010 (expected ADDITIVE). If already
-- present, the definition is compared with Migration 010's exact source body.
WITH target AS (
  SELECT p.oid,n.nspname,p.proname,p.proargtypes,p.proowner,p.prosecdef,p.prorettype,
         l.lanname,p.proconfig,p.prosrc,
         pg_get_function_identity_arguments(p.oid) AS identity_arguments,
         pg_get_functiondef(p.oid) AS full_definition,
         pg_get_userbyid(p.proowner) AS owner_name
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  JOIN pg_language l ON l.oid=p.prolang
  WHERE n.nspname='public' AND p.proname='approve_membership_application_with_details'
), expected_source AS (
  SELECT $expected$
DECLARE
  v_application public.membership_applications%ROWTYPE;
  v_member_id uuid;
  v_requested_no text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Service role required';
  END IF;

  SELECT * INTO v_application
  FROM public.membership_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND OR v_application.status <> 'pending'
     OR v_application.approval_stage <> 'pending_admin' THEN
    RAISE EXCEPTION 'Application is not pending for final approval';
  END IF;

  v_requested_no := NULLIF(btrim(v_application.requested_membership_no), '');
  IF v_requested_no IS NOT NULL THEN
    IF length(v_requested_no) NOT BETWEEN 3 AND 40 OR v_requested_no ~ '[[:cntrl:]]' THEN
      RAISE EXCEPTION 'Requested membership number is invalid';
    END IF;
    IF EXISTS (SELECT 1 FROM public.members WHERE membership_no = v_requested_no) THEN
      RAISE EXCEPTION 'Requested membership number is already assigned';
    END IF;
  END IF;

  v_member_id := public.approve_membership_application(
    p_application_id, p_user_id, p_actor_id, p_unit_id, p_designation_id
  );

  UPDATE public.members
  SET membership_no = COALESCE(v_requested_no, membership_no),
      public_directory_consent = v_application.public_directory_consent,
      public_directory = v_application.public_directory_consent,
      public_photo_consent = v_application.public_photo_consent,
      public_photo = v_application.public_photo_consent
  WHERE id = v_member_id AND status = 'approved';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Approved member row could not be updated';
  END IF;

  RETURN v_member_id;
END;
$expected$ AS body
), objects AS (
  SELECT 'public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)' AS object_name,
         t.oid,t.owner_name,t.prosecdef,t.lanname,t.proconfig,t.prosrc,t.full_definition,t.prorettype,
         CASE WHEN t.oid IS NULL THEN 'PASS'
              WHEN t.nspname<>'public' OR t.identity_arguments<>'p_application_id uuid, p_user_id uuid, p_actor_id uuid, p_unit_id uuid, p_designation_id uuid' THEN 'FAIL'
              WHEN format_type(t.prorettype,NULL)<>'uuid' THEN 'FAIL'
              WHEN t.prosecdef IS TRUE OR t.lanname<>'plpgsql' THEN 'FAIL'
              WHEN t.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog, public, auth']::text[] THEN 'FAIL'
              WHEN regexp_replace(trim(t.prosrc),'[[:space:]]+',' ','g') <>
                   regexp_replace(trim((SELECT body FROM expected_source)),'[[:space:]]+',' ','g') THEN 'FAIL'
              ELSE 'PASS' END AS status,
         CASE WHEN t.oid IS NULL THEN 'NOT CREATED YET: Migration 010 creates it'
              ELSE 'owner='||t.owner_name||'; security_definer='||t.prosecdef::text||'; language='||t.lanname||'; proconfig='||coalesce(array_to_string(t.proconfig,','),'<none>') END AS observed
  FROM (SELECT 1) seed LEFT JOIN target t ON true
)
SELECT status,object_name,observed,
       CASE WHEN oid IS NULL THEN 'Expected pre-migration state'
            ELSE full_definition END AS exact_definition_or_state
FROM objects
UNION ALL
SELECT CASE WHEN to_regprocedure('public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)') IS NULL THEN 'FAIL'
            WHEN NOT p.prosecdef THEN 'FAIL'
            WHEN l.lanname<>'plpgsql' THEN 'FAIL'
            ELSE 'PASS' END,
       'public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)',
       CASE WHEN p.oid IS NULL THEN 'MISSING' ELSE 'owner='||pg_get_userbyid(p.proowner)||'; security_definer='||p.prosecdef::text||'; language='||l.lanname END,
       CASE WHEN p.oid IS NULL THEN 'Required pre-existing approval RPC is missing'
            ELSE pg_get_functiondef(p.oid) END
FROM pg_proc p
JOIN pg_namespace n ON n.oid=p.pronamespace
JOIN pg_language l ON l.oid=p.prolang
WHERE n.nspname='public' AND p.oid=to_regprocedure('public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)')
UNION ALL
SELECT 'FAIL','public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)','MISSING','Migration 010 requires the Migration 008 approval RPC'
WHERE to_regprocedure('public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)') IS NULL;

-- Result Set 5: wrapper direct ACL and effective EXECUTE access. The function
-- owner’s built-in grant-option row is expected. Unexpected direct grants,
-- grant options, or inherited client/custom-role execution are FAIL. A missing
-- If the wrapper exists but service_role lacks EXECUTE, report REVIEW; the
-- future GRANT in Migration 010 is not represented as a current permission.
WITH fn AS (
  SELECT p.oid,p.proowner FROM pg_proc p
  WHERE p.oid=to_regprocedure('public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)')
), direct_acl AS (
  SELECT fn.oid,fn.proowner,a.grantee,a.grantor,a.privilege_type,a.is_grantable,
         CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee_name,
         pg_get_userbyid(a.grantor) AS grantor_name
  FROM fn CROSS JOIN LATERAL aclexplode(coalesce(
    (SELECT p.proacl FROM pg_proc p WHERE p.oid=fn.oid),
    acldefault('f',fn.proowner)
  )) a
), acl_rows AS (
  SELECT CASE
           WHEN grantee=proowner AND grantor=proowner AND privilege_type='EXECUTE' AND is_grantable THEN 'PASS'
           WHEN grantee=to_regrole('service_role') AND privilege_type='EXECUTE' AND NOT is_grantable THEN 'PASS'
           ELSE 'FAIL'
         END AS status,
         'direct EXECUTE ACL' AS check_name,
         grantee_name AS role_name,
         privilege_type,
         is_grantable,
         grantor_name,
         CASE WHEN grantee=proowner THEN 'Function owner inherent EXECUTE grant-option'
              WHEN grantee=to_regrole('service_role') AND NOT is_grantable THEN 'Intended service_role EXECUTE grant'
              ELSE 'Unexpected direct role or grant-option access' END AS interpretation
  FROM direct_acl
  WHERE privilege_type='EXECUTE'
), effective_rows AS (
  SELECT CASE
           WHEN fn.oid IS NULL THEN 'REVIEW'
           WHEN r.rolsuper THEN 'REVIEW'
           WHEN r.oid=fn.proowner THEN 'PASS'
           WHEN r.rolname='service_role' AND has_function_privilege(r.oid,fn.oid,'EXECUTE') THEN 'PASS'
           WHEN r.rolname='service_role' THEN 'REVIEW'
           WHEN has_function_privilege(r.oid,fn.oid,'EXECUTE') THEN 'FAIL'
           ELSE 'PASS' END AS status,
         'effective/inherited EXECUTE' AS check_name,
         r.rolname AS role_name,
         'EXECUTE'::text AS privilege_type,
         NULL::boolean AS is_grantable,
         NULL::text AS grantor_name,
         CASE WHEN fn.oid IS NULL THEN 'NOT CREATED YET; migration will grant service_role'
              WHEN r.rolsuper THEN 'Superuser has inherent execution authority; direct ACLs are checked separately'
              WHEN r.oid=fn.proowner THEN 'Owner execution is inherent'
              WHEN r.rolname='service_role' AND has_function_privilege(r.oid,fn.oid,'EXECUTE') THEN 'Intended service_role access'
              WHEN r.rolname='service_role' THEN 'No current effective EXECUTE; Migration 010 intends to grant it'
              WHEN has_function_privilege(r.oid,fn.oid,'EXECUTE') THEN 'Unexpected effective access, possibly inherited through membership'
              ELSE 'No effective EXECUTE' END AS interpretation
  FROM pg_roles r CROSS JOIN (SELECT oid,proowner FROM fn UNION ALL SELECT NULL::oid,NULL::oid WHERE NOT EXISTS(SELECT 1 FROM fn)) fn
)
SELECT * FROM acl_rows
UNION ALL
SELECT * FROM effective_rows
UNION ALL
SELECT CASE WHEN to_regprocedure('public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)') IS NULL THEN 'PASS' ELSE 'REVIEW' END,
       'direct EXECUTE ACL','<no direct EXECUTE grants>',NULL::text,NULL::boolean,NULL::text,
       CASE WHEN to_regprocedure('public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)') IS NULL THEN 'Expected before additive CREATE' ELSE 'Inspect ACL rows above' END
WHERE NOT EXISTS (SELECT 1 FROM acl_rows);

-- Result Set 6: every index Migration 010 relies on or creates. The new
-- partial index is PASS when absent (to be created), but a same-name object
-- with any different structure is FAIL because IF NOT EXISTS would skip it.
WITH expected AS (
  SELECT 'public.membership_applications_pending_requested_member_no_uidx'::text AS index_name,
         'public.membership_applications'::text AS table_name,
         'requested_membership_no'::text AS column_name,
         true AS expected_unique,
         'status=''pending''::textandrequested_membership_noisnotnull'::text AS expected_predicate
), found AS (
  SELECT e.*,c.oid AS rel_oid,c.relkind,idx.indexrelid,idx.indisunique,idx.indisvalid,
         idx.indisready,idx.indimmediate,idx.indpred,idx.indnkeyatts,idx.indnatts,
         am.amname,pg_get_expr(idx.indpred,idx.indrelid) AS predicate,
         pg_get_indexdef(idx.indexrelid) AS full_definition,
         tbl.oid AS indexed_table_oid,
         keyatt.attname AS only_key_column,
         CASE
           WHEN to_regclass(e.table_name) IS NULL THEN 'FAIL'
           WHEN c.oid IS NULL THEN 'PASS'
           WHEN c.relkind<>'i' OR idx.indexrelid IS NULL OR tbl.oid<>to_regclass(e.table_name) THEN 'FAIL'
           WHEN NOT idx.indisunique OR NOT idx.indisvalid OR NOT idx.indisready OR NOT idx.indimmediate THEN 'FAIL'
           WHEN idx.indnkeyatts<>1 OR idx.indnatts<>1 OR keyatt.attname<>e.column_name THEN 'FAIL'
           WHEN am.amname<>'btree' OR idx.indpred IS NULL THEN 'FAIL'
           WHEN regexp_replace(lower(pg_get_expr(idx.indpred,idx.indrelid)),'[[:space:]()]','','g')<>e.expected_predicate THEN 'FAIL'
           ELSE 'PASS'
         END AS status
  FROM expected e
  LEFT JOIN pg_class c ON c.relnamespace='public'::regnamespace AND c.relname=split_part(e.index_name,'.',2)
  LEFT JOIN pg_index idx ON idx.indexrelid=c.oid
  LEFT JOIN pg_class tbl ON tbl.oid=idx.indrelid
  LEFT JOIN pg_am am ON am.oid=c.relam
  LEFT JOIN pg_attribute keyatt ON keyatt.attrelid=idx.indrelid AND keyatt.attnum=idx.indkey[0]
)
SELECT status,
       index_name,
       CASE WHEN rel_oid IS NULL THEN 'ABSENT: Migration 010 will create it'
            ELSE coalesce(indexed_table_oid::regclass::text,'<not an index on the expected table>')||': '||coalesce(full_definition,relkind::text) END AS observed_definition,
       'unique btree(requested_membership_no) WHERE status = pending AND requested_membership_no IS NOT NULL; valid, ready, immediate; no INCLUDE columns' AS expected_definition,
       CASE WHEN rel_oid IS NULL THEN 'CREATE UNIQUE INDEX IF NOT EXISTS will create the intended index'
            WHEN status='FAIL' THEN 'A wrong same-name object (including on another table) makes IF NOT EXISTS skip the intended index'
            ELSE 'Existing definition matches migration intent' END AS interpretation
FROM found
UNION ALL
SELECT CASE WHEN to_regclass('public.members') IS NULL THEN 'FAIL'
            WHEN EXISTS (
              SELECT 1 FROM pg_index i
              JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=i.indkey[0]
              JOIN pg_class idx ON idx.oid=i.indexrelid
              JOIN pg_am am ON am.oid=idx.relam
              WHERE i.indrelid=to_regclass('public.members')
                AND i.indisunique IS TRUE AND i.indisvalid IS TRUE AND i.indisready IS TRUE
                AND i.indimmediate IS TRUE AND i.indpred IS NULL
                AND i.indnkeyatts=1 AND i.indnatts=1 AND a.attname='membership_no'
                AND am.amname='btree'
            ) THEN 'PASS' ELSE 'FAIL' END,
       'existing unique index on public.members(membership_no)',
       coalesce((SELECT string_agg(pg_get_indexdef(i.indexrelid),'; ')
         FROM pg_index i JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=i.indkey[0]
         WHERE i.indrelid=to_regclass('public.members') AND i.indisunique AND a.attname='membership_no'),'<none>'),
       'A valid, ready, immediate, single-key, non-partial UNIQUE index or constraint is required to prevent duplicate assigned member numbers',
       'Manual-number duplicate check also relies on the members unique constraint';

-- Result Set 7: existing RPC dependency and actual function properties/ACL.
WITH fn AS (
  SELECT p.oid,p.proowner,p.prosecdef,p.proconfig,p.proacl,l.lanname,
         pg_get_functiondef(p.oid) AS full_definition,
         pg_get_userbyid(p.proowner) AS owner_name
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang
  WHERE p.oid=to_regprocedure('public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)')
)
SELECT CASE WHEN fn.oid IS NULL THEN 'FAIL'
            WHEN NOT fn.prosecdef OR fn.lanname<>'plpgsql' THEN 'FAIL'
            WHEN fn.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog, public']::text[] THEN 'FAIL'
            WHEN NOT has_function_privilege('service_role',fn.oid,'EXECUTE') THEN 'FAIL'
            WHEN has_function_privilege('anon',fn.oid,'EXECUTE') OR has_function_privilege('authenticated',fn.oid,'EXECUTE') THEN 'FAIL'
            ELSE 'PASS' END AS status,
       'public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)' AS function_name,
       CASE WHEN fn.oid IS NULL THEN 'MISSING'
            ELSE 'owner='||fn.owner_name||'; security_definer='||fn.prosecdef::text||'; language='||fn.lanname||'; proconfig='||coalesce(array_to_string(fn.proconfig,','),'<none>') END AS observed,
       coalesce(fn.full_definition,'<function required from Migration 008>') AS full_definition
FROM (SELECT 1) seed LEFT JOIN fn ON true
UNION ALL
SELECT CASE WHEN fn.oid IS NULL THEN 'FAIL'
            WHEN acl.grantee=0 THEN 'FAIL'
            WHEN acl.grantee IN (to_regrole('anon'),to_regrole('authenticated')) THEN 'FAIL'
            WHEN acl.grantee=fn.proowner AND acl.privilege_type='EXECUTE' THEN 'PASS'
            WHEN acl.grantee=to_regrole('service_role') AND NOT acl.is_grantable THEN 'PASS'
            ELSE 'FAIL' END,
       'approval RPC direct EXECUTE ACL',
       CASE WHEN acl.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(acl.grantee) END,
       'privilege='||acl.privilege_type||'; grant_option='||acl.is_grantable::text||'; grantor='||pg_get_userbyid(acl.grantor)
FROM fn CROSS JOIN LATERAL aclexplode(coalesce(fn.proacl,acldefault('f',fn.proowner))) acl
WHERE acl.privilege_type='EXECUTE'
UNION ALL
SELECT CASE WHEN fn.oid IS NULL THEN 'FAIL'
            WHEN r.oid=fn.proowner THEN 'PASS'
            WHEN r.rolsuper THEN 'REVIEW'
            WHEN r.rolname='service_role' AND has_function_privilege(r.oid,fn.oid,'EXECUTE') THEN 'PASS'
            WHEN r.rolname='service_role' THEN 'FAIL'
            WHEN has_function_privilege(r.oid,fn.oid,'EXECUTE') THEN 'FAIL'
            ELSE 'PASS' END,
       'approval RPC effective/inherited EXECUTE',r.rolname,
       CASE WHEN fn.oid IS NULL THEN 'Function missing'
            WHEN r.oid=fn.proowner THEN 'Owner execution is inherent'
            WHEN r.rolsuper THEN 'Superuser inherent authority; direct ACL is checked above'
            WHEN has_function_privilege(r.oid,fn.oid,'EXECUTE') THEN 'Unexpected effective access'
            ELSE 'No effective EXECUTE' END
FROM pg_roles r CROSS JOIN (SELECT oid,proowner FROM fn UNION ALL SELECT NULL::oid,NULL::oid WHERE NOT EXISTS(SELECT 1 FROM fn)) fn
UNION ALL
SELECT CASE WHEN r.oid IS NULL THEN 'FAIL'
            WHEN format_type(p.prorettype,NULL)<>'text' THEN 'FAIL'
            WHEN NOT has_function_privilege('service_role',p.oid,'EXECUTE') THEN 'FAIL'
            ELSE 'PASS' END,
       'auth.role() runtime-guard prerequisite',
       CASE WHEN r.oid IS NULL THEN 'MISSING' ELSE 'return='||format_type(p.prorettype,NULL) END,
       'The wrapper requires auth.role() to return text and be executable by service_role'
FROM (SELECT to_regprocedure('auth.role()')::oid AS oid) r
LEFT JOIN pg_proc p ON p.oid=r.oid;

-- Result Set 8: service_role execution context, required table privileges,
-- RLS/FORCE RLS state, owners, and existing policies. The wrapper is
-- SECURITY INVOKER, so table access is evaluated as service_role, not owner.
WITH svc AS (SELECT oid,rolname,rolbypassrls FROM pg_roles WHERE rolname='service_role'),
required(table_name,privilege_name) AS (
  VALUES
    ('public.membership_applications','SELECT'),
    ('public.membership_applications','INSERT'),
    ('public.membership_applications','UPDATE'),
    ('public.members','SELECT'),
    ('public.members','UPDATE')
), objects AS (
  SELECT r.table_name,r.privilege_name,to_regclass(r.table_name) AS relid
  FROM required r
)
SELECT CASE WHEN svc.oid IS NULL THEN 'FAIL'
            WHEN relid IS NULL THEN 'FAIL'
            WHEN has_table_privilege(svc.oid,relid,privilege_name) THEN 'PASS'
            ELSE 'FAIL' END AS status,
       coalesce(table_name,'service_role') AS object_name,
       coalesce(privilege_name,'BYPASSRLS') AS required_access,
       CASE WHEN svc.oid IS NULL THEN 'service_role role is missing'
            WHEN relid IS NULL THEN 'table is missing'
            WHEN has_table_privilege(svc.oid,relid,privilege_name) THEN 'effective privilege present'
            ELSE 'required effective privilege absent' END AS observed
FROM objects CROSS JOIN (SELECT oid,rolbypassrls FROM svc) svc
UNION ALL
SELECT CASE WHEN svc.oid IS NULL THEN 'FAIL' WHEN svc.rolbypassrls THEN 'PASS' ELSE 'FAIL' END,
       'service_role','BYPASSRLS',coalesce(svc.rolbypassrls::text,'role missing')
FROM (SELECT 1) seed LEFT JOIN svc ON true
UNION ALL
SELECT CASE WHEN c.oid IS NULL THEN 'FAIL'
            WHEN NOT c.relrowsecurity THEN 'FAIL'
            WHEN svc.rolbypassrls THEN 'PASS'
            WHEN c.relowner=svc.oid AND NOT c.relforcerowsecurity THEN 'PASS'
            ELSE 'FAIL' END,
       n.nspname||'.'||c.relname,
       'RLS enabled='||c.relrowsecurity::text||'; FORCE RLS='||c.relforcerowsecurity::text,
       'owner='||pg_get_userbyid(c.relowner)||'; service_role bypass='||coalesce(svc.rolbypassrls::text,'false')
FROM (VALUES('public','membership_applications'),('public','members')) x(schema_name,table_name)
LEFT JOIN pg_namespace n ON n.nspname=x.schema_name
LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=x.table_name
CROSS JOIN (SELECT oid,rolbypassrls FROM svc) svc
UNION ALL
SELECT 'REVIEW','existing RLS policy',schemaname||'.'||tablename||'.'||policyname,
       'command='||cmd||'; roles='||roles::text||'; USING='||coalesce(qual,'<none>')||'; CHECK='||coalesce(with_check,'<none>')
FROM pg_policies
WHERE schemaname='public' AND tablename IN ('membership_applications','members')
UNION ALL
SELECT CASE WHEN to_regclass('public.membership_applications') IS NULL THEN 'FAIL'
            WHEN coalesce(has_table_privilege(r.oid,to_regclass('public.membership_applications'),'INSERT'),false)
                  OR coalesce(has_table_privilege(r.oid,to_regclass('public.membership_applications'),'UPDATE'),false)
            THEN 'FAIL' ELSE 'PASS' END,
       'client write privilege: public.membership_applications',r.rolname,
       'INSERT='||coalesce(has_table_privilege(r.oid,to_regclass('public.membership_applications'),'INSERT'),false)::text||
       '; UPDATE='||coalesce(has_table_privilege(r.oid,to_regclass('public.membership_applications'),'UPDATE'),false)::text
FROM pg_roles r WHERE r.rolname IN ('anon','authenticated');
-- Result Set 9: expected application/member policy names plus unknown-policy
-- detection. Expected policy definitions remain REVIEW for manual inspection.
WITH expected(schemaname,tablename,policyname) AS (
  VALUES
    ('public','membership_applications','scoped_applications_read'),
    ('public','membership_applications','applications_public_submit'),
    ('public','members','scoped_members_read')
)
SELECT CASE WHEN p.policyname IS NULL THEN 'FAIL' ELSE 'REVIEW' END,
       'RLS policy definition: '||e.schemaname||'.'||e.tablename||'.'||e.policyname,
       coalesce(p.cmd,'MISSING')||'; permissive='||coalesce(p.permissive,'<none>')||'; roles='||coalesce(p.roles::text,'<none>'),
       'USING='||coalesce(p.qual,'<none>')||'; CHECK='||coalesce(p.with_check,'<none>')
FROM expected e LEFT JOIN pg_policies p ON p.schemaname=e.schemaname AND p.tablename=e.tablename AND p.policyname=e.policyname
UNION ALL
SELECT 'FAIL','unexpected public policy: '||p.schemaname||'.'||p.tablename||'.'||p.policyname,
       'command='||p.cmd||'; roles='||p.roles::text,
       'Unexpected permissive policies can widen access because PostgreSQL combines permissive policies with OR'
FROM pg_policies p
WHERE p.schemaname='public' AND p.tablename IN ('membership_applications','members')
  AND p.policyname NOT IN ('scoped_applications_read','applications_public_submit','scoped_members_read');

-- Result Set 10: migration executor DDL ability and private-photo storage.
-- PostgreSQL ownership checks accept the actual owner, a superuser, or a
-- member currently inheriting the owner role's privileges. Check both role
-- membership and USAGE (available privileges); membership alone is not enough.
-- CREATE OR REPLACE also requires CREATE on the schema, checked separately.
-- Skip this result set if Result Set 1 reports a missing Storage relation.
WITH svc AS (SELECT oid,rolbypassrls FROM pg_roles WHERE rolname='service_role'),
required(privilege_name) AS (VALUES('SELECT'),('INSERT'),('DELETE'))
SELECT CASE WHEN x.rolsuper THEN 'PASS'
            WHEN current_user::regrole::oid=c.relowner THEN 'PASS'
            WHEN pg_has_role(current_user,c.relowner,'MEMBER')
             AND pg_has_role(current_user,c.relowner,'USAGE') THEN 'PASS'
            ELSE 'FAIL' END AS status,
       'migration executor ownership: '||c.oid::regclass::text AS object_name,
       pg_get_userbyid(c.relowner) AS actual_owner,
       'executor='||current_user||'; superuser='||x.rolsuper::text||
       '; owner_membership='||pg_has_role(current_user,c.relowner,'MEMBER')::text||
       '; inherited_owner_privileges='||pg_has_role(current_user,c.relowner,'USAGE')::text
FROM pg_class c
JOIN pg_roles x ON x.rolname=current_user
WHERE c.oid IN (to_regclass('public.membership_applications'),to_regclass('public.members'))
UNION ALL
SELECT CASE WHEN has_schema_privilege(current_user,'public','CREATE') THEN 'PASS' ELSE 'FAIL' END,
       'public schema CREATE privilege',current_user,
       has_schema_privilege(current_user,'public','CREATE')::text
UNION ALL
SELECT CASE WHEN x.rolsuper THEN 'PASS'
            WHEN p.oid IS NULL THEN 'PASS'
            WHEN current_user::regrole::oid=p.proowner THEN 'PASS'
            WHEN pg_has_role(current_user,p.proowner,'MEMBER')
             AND pg_has_role(current_user,p.proowner,'USAGE') THEN 'PASS'
            ELSE 'FAIL' END,
       'migration executor may replace wrapper',
       CASE WHEN p.oid IS NULL THEN 'wrapper absent; CREATE privilege is checked above'
            ELSE pg_get_userbyid(p.proowner) END,
       'executor='||current_user||'; superuser='||x.rolsuper::text||
       '; owner_membership='||CASE WHEN p.oid IS NULL THEN 'not applicable' ELSE pg_has_role(current_user,p.proowner,'MEMBER')::text END||
       '; inherited_owner_privileges='||CASE WHEN p.oid IS NULL THEN 'not applicable' ELSE pg_has_role(current_user,p.proowner,'USAGE')::text END
FROM (SELECT oid,proowner FROM pg_proc WHERE oid=to_regprocedure('public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)')) p
RIGHT JOIN (SELECT 1) seed ON true
CROSS JOIN (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) x
UNION ALL
SELECT CASE WHEN b.id IS NULL THEN 'FAIL'
            WHEN b.public IS NOT FALSE OR b.file_size_limit IS DISTINCT FROM 4194304
              OR b.allowed_mime_types IS NULL OR cardinality(b.allowed_mime_types)<>2
              OR NOT (b.allowed_mime_types @> ARRAY['image/jpeg','image/png']) THEN 'FAIL'
            ELSE 'PASS' END,
       'storage.buckets:membership-application-photos',
       CASE WHEN b.id IS NULL THEN 'MISSING' ELSE 'public='||b.public::text END,
       'file_size_limit='||coalesce(b.file_size_limit::text,'<none>')||'; allowed_mime_types='||coalesce(b.allowed_mime_types::text,'<none>')
FROM (SELECT id,public,file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='membership-application-photos') b
RIGHT JOIN (SELECT 1) seed ON true
UNION ALL
SELECT CASE WHEN s.oid IS NULL THEN 'FAIL' WHEN has_table_privilege(s.oid,'storage.objects',r.privilege_name) THEN 'PASS' ELSE 'FAIL' END,
       'storage.objects',r.privilege_name,
       CASE WHEN s.oid IS NULL THEN 'service_role missing' WHEN has_table_privilege(s.oid,'storage.objects',r.privilege_name) THEN 'effective privilege present' ELSE 'required effective privilege absent' END
FROM required r CROSS JOIN (SELECT oid FROM svc) s
UNION ALL
SELECT CASE WHEN c.oid IS NULL OR NOT c.relrowsecurity OR svc.oid IS NULL THEN 'FAIL'
            WHEN svc.rolbypassrls THEN 'PASS'
            WHEN c.relowner=svc.oid AND NOT c.relforcerowsecurity THEN 'PASS'
            ELSE 'FAIL' END,
       'storage.objects RLS',coalesce(c.relrowsecurity::text,'relation missing'),
       'owner='||coalesce(pg_get_userbyid(c.relowner),'<missing>')||'; service_role bypass='||coalesce(svc.rolbypassrls::text,'false')||'; FORCE RLS='||coalesce(c.relforcerowsecurity::text,'false')
FROM (SELECT 1) seed LEFT JOIN pg_class c ON c.oid=to_regclass('storage.objects')
CROSS JOIN (SELECT oid,rolbypassrls FROM svc) svc
UNION ALL
SELECT CASE WHEN EXISTS (
         SELECT 1 FROM pg_policies p
         WHERE p.schemaname='storage' AND p.tablename='objects'
           AND p.policyname NOT IN ('public_media_read','super_admin_public_media_upload','super_admin_public_media_update','super_admin_public_media_delete')
       ) THEN 'FAIL' ELSE 'PASS' END,
       'storage.objects policy allowlist',
       coalesce((SELECT string_agg(policyname,', ' ORDER BY policyname) FROM pg_policies WHERE schemaname='storage' AND tablename='objects'),'<no policies>'),
       'Migration 008 permits exactly four reviewed public-media policies; unknown policies fail closed'
UNION ALL
SELECT CASE WHEN p.policyname IS NULL OR p.permissive<>'PERMISSIVE' OR p.cmd<>e.cmd
                  OR cardinality(p.roles)<>cardinality(e.roles) OR NOT (p.roles @> e.roles)
                  OR (CASE WHEN p.qual IS NULL THEN NULL ELSE regexp_replace(regexp_replace(lower(p.qual),'[[:space:]()]','','g'),'public\.','','g') END) IS DISTINCT FROM e.using_norm
                  OR (CASE WHEN p.with_check IS NULL THEN NULL ELSE regexp_replace(regexp_replace(lower(p.with_check),'[[:space:]()]','','g'),'public\.','','g') END) IS DISTINCT FROM e.check_norm
            THEN 'FAIL' ELSE 'PASS' END,
       'storage.objects expected policy: '||e.policyname,
       coalesce(p.cmd,'MISSING')||'; roles='||coalesce(p.roles::text,'<none>')||'; USING='||coalesce(p.qual,'<none>')||'; CHECK='||coalesce(p.with_check,'<none>'),
       'Exact Migration 008 allowlist entry; all predicates are limited to public-media'
FROM (VALUES
  ('public_media_read','SELECT',ARRAY['anon','authenticated']::name[],'bucket_id=''public-media''::text',NULL::text),
  ('super_admin_public_media_upload','INSERT',ARRAY['authenticated']::name[],NULL::text,'bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role]'),
  ('super_admin_public_media_update','UPDATE',ARRAY['authenticated']::name[],'bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role]','bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role]'),
  ('super_admin_public_media_delete','DELETE',ARRAY['authenticated']::name[],'bucket_id=''public-media''::textandhas_rolearray[''super_admin''::app_role]',NULL::text)
) e(policyname,cmd,roles,using_norm,check_norm)
LEFT JOIN pg_policies p ON p.schemaname='storage' AND p.tablename='objects' AND p.policyname=e.policyname;

-- Result Set 11: executor-specific default function ACLs. If the wrapper is
-- absent, CREATE FUNCTION receives the current executor's defaults. Migration
-- 010 revokes PUBLIC/anon/authenticated, then grants service_role; it does not
-- clean up unexpected custom-role grants or a service_role grant option. A
-- default ACL entry granting EXECUTE back to the executor itself is not a
-- client exposure: the new function is owned by that executor, and ownership
-- already carries the function's inherent privileges. PostgreSQL represents
-- an explicit self-entry in pg_default_acl as non-grantable in some catalogs;
-- do not require is_grantable=true for this narrowly scoped owner entry.
-- Run this preflight as the same role that will execute the migration.
WITH executor AS (
  SELECT oid FROM pg_roles WHERE rolname=current_user
), defaults AS (
  SELECT d.defaclnamespace,a.grantee,a.grantor,a.privilege_type,a.is_grantable,
         CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS role_name,
         CASE WHEN a.grantee=0 OR a.grantee=to_regrole('anon')
                    OR a.grantee=to_regrole('authenticated') THEN 'PASS'
              WHEN a.grantee=e.oid AND a.grantor=e.oid THEN 'PASS'
              WHEN a.grantee=to_regrole('service_role') AND NOT a.is_grantable THEN 'PASS'
              ELSE 'FAIL' END AS status,
         CASE WHEN a.grantee=0 OR a.grantee=to_regrole('anon')
                    OR a.grantee=to_regrole('authenticated') THEN 'Migration 010 revokes this default grant'
              WHEN a.grantee=e.oid AND a.grantor=e.oid THEN 'Executor self-EXECUTE default; function owner access is inherent and expected'
              WHEN a.grantee=to_regrole('service_role') AND NOT a.is_grantable THEN 'Intended service_role execution'
              ELSE 'Unexpected grant survives Migration 010 create/revoke sequence' END AS interpretation
  FROM pg_default_acl d
  JOIN executor e ON e.oid=d.defaclrole
  CROSS JOIN LATERAL aclexplode(d.defaclacl) a
  WHERE d.defaclobjtype='f'
    AND (d.defaclnamespace=0 OR d.defaclnamespace='public'::regnamespace)
    AND to_regprocedure('public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)') IS NULL
    AND a.privilege_type='EXECUTE'
), service_role_edges AS (
  SELECT m.member,
         string_agg(
           'member='||quote_ident(pg_get_userbyid(m.member))||
           '; granted_role='||quote_ident(pg_get_userbyid(m.roleid))||
           '; grantor='||quote_ident(pg_get_userbyid(m.grantor))||
           '; admin_option='||m.admin_option::text,
           ' | ' ORDER BY m.roleid,m.grantor,m.admin_option
         ) AS edge_details
  FROM pg_auth_members m
  WHERE pg_has_role(m.roleid,to_regrole('service_role'),'USAGE')
  GROUP BY m.member
)
SELECT status,'current_user default function ACL' AS check_name,role_name,
       privilege_type,is_grantable,interpretation,
       (CASE WHEN defaclnamespace=0 THEN 'global' ELSE defaclnamespace::regnamespace::text END)||
         '; grantor='||pg_get_userbyid(grantor) AS ACL_scope_and_grantor
FROM defaults
UNION ALL
SELECT 'PASS','current_user default function ACL','<no explicit executor default ACL>',
       'EXECUTE',NULL::boolean,
       'Built-in default EXECUTE to PUBLIC is revoked by Migration 010; inspect any global/schema defaults separately',
       'none'
WHERE EXISTS (SELECT 1 FROM executor) AND NOT EXISTS (SELECT 1 FROM defaults)
UNION ALL
SELECT 'PASS','current_user default function ACL','<existing wrapper: defaults not applied>',
       'EXECUTE',NULL::boolean,
       'CREATE OR REPLACE preserves the existing function ACL; Result Set 5 audits its current ACL',
       'not applicable'
WHERE to_regprocedure('public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)') IS NOT NULL
UNION ALL
SELECT 'FAIL','current_user default function ACL',current_user,
       'EXECUTE',NULL::boolean,'current_user could not be resolved in pg_roles','executor'
WHERE NOT EXISTS (SELECT 1 FROM executor)
UNION ALL

-- The final service_role grant also propagates through role membership. Client
-- roles and unexpected non-admin roles are blockers. Superusers already have
-- inherent database-wide authority; the exact migration executor is also
-- surfaced as REVIEW rather than triggering an automatic managed-role change.
-- Inspect the live pg_auth_members grantor/admin_option and role attributes
-- before proceeding. This does not make inherited service_role access safe by
-- itself; it leaves the migration executor's role provenance for an explicit
-- live administrative review rather than asserting that its membership is managed.
SELECT CASE WHEN r.rolname IN ('anon','authenticated') THEN 'FAIL'
            WHEN r.rolsuper OR r.rolname=current_user THEN 'REVIEW'
            ELSE 'FAIL' END AS status,
       'roles inheriting service_role membership' AS check_name,
       r.rolname AS role_name,
       'effective service_role privileges' AS privilege,
       NULL::boolean AS grant_option,
       CASE WHEN r.rolsuper THEN 'Superuser inherent authority; not a revocable role grant; inspect as administrative context'
            WHEN r.rolname=current_user THEN 'Migration executor inherits service_role EXECUTE; inspect pg_auth_members grantor/admin_option and confirm this remains a trusted managed database principal; do not revoke automatically'
            ELSE 'Unexpected non-admin role would inherit service_role EXECUTE after Migration 010; investigate membership before proceeding' END AS interpretation,
       'pg_has_role(..., service_role, USAGE); rolinherit='||r.rolinherit::text||
         '; membership edges: '||coalesce(edge.edge_details,'no enumerated membership edge') AS source
FROM pg_roles r
LEFT JOIN service_role_edges edge ON edge.member=r.oid
WHERE r.oid<>to_regrole('service_role')
  AND pg_has_role(r.oid,to_regrole('service_role'),'USAGE');

-- Result Set 12: keys the existing approval routine relies on. Matching is
-- structural, so harmless constraint naming differences do not create false failures.
WITH expected(schema_name,table_name,key_columns,kind) AS (
  VALUES
    ('public','membership_applications',ARRAY['id']::text[],'p'),
    ('public','members',ARRAY['id']::text[],'p'),
    ('public','members',ARRAY['user_id']::text[],'u'),
    ('public','profiles',ARRAY['id']::text[],'p'),
    ('public','user_roles',ARRAY['user_id','role']::text[],'p'),
    ('public','organizational_units',ARRAY['id']::text[],'p'),
    ('public','designations',ARRAY['id']::text[],'p')
), observed AS (
  SELECT e.*,to_regclass(format('%I.%I',e.schema_name,e.table_name)) AS relid,
         ARRAY(
           SELECT a.attnum::smallint
           FROM unnest(e.key_columns) WITH ORDINALITY wanted(column_name,ord)
           JOIN pg_attribute a ON a.attrelid=to_regclass(format('%I.%I',e.schema_name,e.table_name))
                              AND a.attname=wanted.column_name AND a.attnum>0 AND NOT a.attisdropped
           ORDER BY wanted.ord
         )::smallint[] AS key_attnums
  FROM expected e
)
SELECT CASE WHEN relid IS NULL OR cardinality(key_attnums)<>cardinality(key_columns) THEN 'FAIL'
            WHEN EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid=observed.relid
                         AND c.contype::text=kind AND c.conkey=key_attnums) THEN 'PASS'
            ELSE 'FAIL' END AS status,
       schema_name||'.'||table_name||'('||array_to_string(key_columns,',')||')' AS object_name,
       CASE WHEN relid IS NULL THEN 'TABLE MISSING'
            ELSE coalesce((SELECT string_agg(pg_get_constraintdef(c.oid),'; ')
                           FROM pg_constraint c WHERE c.conrelid=observed.relid
                             AND c.contype::text=kind AND c.conkey=key_attnums),'<required key missing>') END AS observed_definition,
       CASE WHEN kind='p' THEN 'Primary key required by approval workflow'
            ELSE 'Unique user link required by approval workflow' END AS purpose
FROM observed;

-- Result Set 13: duplicate pending requested numbers block Migration 010's
-- unique-index creation. Assigned-number collisions will block approval later.
-- This set assumes Result Set 1 confirmed public.membership_applications and
-- public.members exist; stop after Result Set 1 if either is missing.
WITH requested_column AS (
  SELECT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid=to_regclass('public.membership_applications')
      AND attname='requested_membership_no' AND attnum>0 AND NOT attisdropped
  ) AS present
), pending AS (
  SELECT to_jsonb(a)->>'requested_membership_no' AS requested_no
  FROM public.membership_applications a
  WHERE a.status='pending' AND to_jsonb(a)->>'requested_membership_no' IS NOT NULL
), duplicate_numbers AS (
  SELECT requested_no FROM pending GROUP BY requested_no HAVING count(*)>1
), assigned_collisions AS (
  SELECT DISTINCT p.requested_no
  FROM pending p JOIN public.members m ON m.membership_no=NULLIF(btrim(p.requested_no),'')
)
SELECT CASE WHEN NOT requested_column.present THEN 'REVIEW'
            WHEN (SELECT count(*) FROM duplicate_numbers)>0 THEN 'FAIL'
            ELSE 'PASS' END AS status,
       'pending requested membership-number duplicates' AS check_name,
       CASE WHEN NOT requested_column.present THEN 'NOT CREATED YET'
            ELSE (SELECT count(*)::text FROM duplicate_numbers)||' duplicated value(s)' END AS observed,
       'Migration 010 raises an exception before index creation if duplicate pending values exist' AS migration_behavior
FROM requested_column
UNION ALL
SELECT CASE WHEN NOT requested_column.present THEN 'REVIEW'
            WHEN (SELECT count(*) FROM assigned_collisions)>0 THEN 'REVIEW'
            ELSE 'PASS' END,
       'pending requested numbers already assigned to members',
       CASE WHEN NOT requested_column.present THEN 'NOT CREATED YET'
            ELSE (SELECT count(*)::text FROM assigned_collisions)||' collision(s)' END,
       'Approval wrapper rejects assigned-number collisions; review these applications individually'
FROM requested_column;

-- Result Set 14: Migration 007's membership-number sequence, trigger function,
-- and BEFORE ROW INSERT OR UPDATE OF status trigger prerequisite.
SELECT CASE WHEN to_regclass('public.membership_number_seq') IS NULL THEN 'FAIL'
            ELSE 'PASS' END AS status,
       'public.membership_number_seq' AS object_name,
       coalesce(to_regclass('public.membership_number_seq')::text,'MISSING') AS observed,
       'Migration 007 sequence must exist for approval-trigger number allocation'
UNION ALL
SELECT CASE WHEN p.oid IS NULL OR format_type(p.prorettype,NULL)<>'trigger' OR l.lanname<>'plpgsql' THEN 'FAIL'
            ELSE 'PASS' END,
       'public.assign_membership_number()',
       CASE WHEN p.oid IS NULL THEN 'MISSING'
            ELSE 'return='||format_type(p.prorettype,NULL)||'; language='||l.lanname||'; owner='||pg_get_userbyid(p.proowner) END,
       'Required trigger function from Migration 007'
FROM (SELECT 1) seed
LEFT JOIN pg_proc p ON p.oid=to_regprocedure('public.assign_membership_number()')
LEFT JOIN pg_language l ON l.oid=p.prolang
UNION ALL
SELECT CASE WHEN t.oid IS NULL OR to_regprocedure('public.assign_membership_number()') IS NULL
                  OR t.tgtype<>23 OR t.tgenabled NOT IN ('O','A')
                  OR t.tgfoid<>to_regprocedure('public.assign_membership_number()')::oid THEN 'FAIL'
            WHEN cardinality(t.tgattr::smallint[])<>1
                  OR status_attnum.attnum IS NULL
                  OR NOT (status_attnum.attnum=ANY(t.tgattr::smallint[])) THEN 'FAIL'
            ELSE 'PASS' END,
       'public.members.members_assign_membership_number',
       CASE WHEN t.oid IS NULL THEN 'MISSING'
            ELSE 'tgtype='||t.tgtype::text||'; enabled='||t.tgenabled::text||'; function='||t.tgfoid::regprocedure::text END,
       'Expected BEFORE ROW INSERT OR UPDATE OF status only; tgtype=23 and enabled O/A'
FROM (SELECT 1) seed
LEFT JOIN pg_trigger t ON t.tgrelid=to_regclass('public.members')
                      AND t.tgname='members_assign_membership_number' AND NOT t.tgisinternal
LEFT JOIN pg_attribute status_attnum ON status_attnum.attrelid=to_regclass('public.members')
                                    AND status_attnum.attname='status'
                                    AND status_attnum.attnum>0 AND NOT status_attnum.attisdropped;
