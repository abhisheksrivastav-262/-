BEGIN;

-- Short-lived, single-use confirmations contain only a SHA-256 token hash.
-- The table has no client policies; only trusted server code uses service_role.
DO $$
DECLARE
  v_table text;
  v_column text;
  v_relation oid;
  v_owner oid;
  v_force_rls boolean;
  v_bypass_rls boolean;
  v_executor oid;
  v_auth_role_fn oid;
BEGIN
  IF to_regrole('service_role') IS NULL THEN
    RAISE EXCEPTION 'service_role is required for secure CMS deletion.';
  END IF;
  IF to_regrole('anon') IS NULL OR to_regrole('authenticated') IS NULL THEN
    RAISE EXCEPTION 'Supabase anon and authenticated roles are required for client-access preflight.';
  END IF;
  IF to_regprocedure('public.admin_permanently_delete_content(uuid,text,uuid,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected CMS permanent-delete RPC already exists; inspect it before applying this migration.';
  END IF;
  IF to_regclass('public.admin_content_delete_confirmations') IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected CMS delete confirmation table already exists; inspect it before applying this migration.';
  END IF;

  FOREACH v_table IN ARRAY ARRAY[
    'projects', 'news', 'events', 'photo_albums', 'gallery_images', 'videos',
    'awards', 'annual_audit_reports', 'homepage_slides', 'management_team',
    'site_page_sections', 'activity_logs', 'profiles', 'user_roles'
  ] LOOP
    v_relation := to_regclass(format('public.%I', v_table));
    IF v_relation IS NULL THEN
      RAISE EXCEPTION 'Required table public.% is missing; CMS deletion migration stopped.', v_table;
    END IF;
  END LOOP;

  FOR v_table, v_column IN
    SELECT * FROM (VALUES
      ('projects','title'), ('news','title'), ('events','title'), ('photo_albums','title'),
      ('gallery_images','caption'), ('videos','title'), ('awards','title'),
      ('annual_audit_reports','title'), ('homepage_slides','title'), ('management_team','name'),
      ('site_page_sections','title')
    ) AS targets(table_name, title_column)
  LOOP
    v_relation := to_regclass(format('public.%I', v_table));
    IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = v_relation AND attname = 'id' AND atttypid = 'uuid'::regtype AND NOT attisdropped)
       OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = v_relation AND attname = v_column AND atttypid IN ('text'::regtype, 'character varying'::regtype) AND NOT attisdropped) THEN
      RAISE EXCEPTION 'CMS deletion target public.% has incompatible id or display-name columns.', v_table;
    END IF;
  END LOOP;

  IF NOT has_table_privilege(current_user, 'public.activity_logs', 'INSERT')
     OR NOT has_column_privilege(current_user, 'public.activity_logs', 'id', 'SELECT')
     OR NOT has_table_privilege(current_user, 'public.profiles', 'SELECT')
     OR NOT has_table_privilege(current_user, 'public.user_roles', 'SELECT') THEN
    RAISE EXCEPTION 'Migration executor lacks required activity_logs/profile/role privileges.';
  END IF;
  IF to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'auth.users is required for delete-confirmation ownership integrity.';
  END IF;
  v_auth_role_fn := to_regprocedure('auth.role()')::oid;
  IF v_auth_role_fn IS NULL THEN
    RAISE EXCEPTION 'auth.role() is required for the service_role runtime guard.';
  END IF;
  IF NOT has_schema_privilege(current_user, 'public', 'CREATE')
     OR NOT has_schema_privilege(current_user, 'auth', 'USAGE')
     OR NOT has_function_privilege(current_user, v_auth_role_fn, 'EXECUTE') THEN
    RAISE EXCEPTION 'Migration executor lacks required public/auth schema or auth.role() privileges.';
  END IF;
  IF NOT has_table_privilege(current_user, 'auth.users', 'REFERENCES') THEN
    RAISE EXCEPTION 'Migration executor lacks REFERENCES on auth.users for confirmation ownership integrity.';
  END IF;

  SELECT oid INTO v_executor FROM pg_roles WHERE rolname = current_user;
  SELECT (rolbypassrls OR rolsuper) INTO v_bypass_rls FROM pg_roles WHERE oid = v_executor;
  FOREACH v_table IN ARRAY ARRAY[
    'projects', 'news', 'events', 'photo_albums', 'gallery_images', 'videos',
    'awards', 'annual_audit_reports', 'homepage_slides', 'management_team',
    'site_page_sections', 'activity_logs', 'profiles', 'user_roles'
  ] LOOP
    v_relation := to_regclass(format('public.%I', v_table));
    SELECT c.relowner, c.relforcerowsecurity INTO v_owner, v_force_rls
    FROM pg_class c WHERE c.oid = v_relation;
    IF v_table NOT IN ('activity_logs', 'profiles', 'user_roles')
       AND (NOT has_table_privilege(current_user, v_relation, 'SELECT')
            OR NOT has_table_privilege(current_user, v_relation, 'DELETE')) THEN
      RAISE EXCEPTION 'Migration executor lacks DELETE on public.%.', v_table;
    END IF;
    IF v_table = 'activity_logs' AND (NOT has_table_privilege(current_user, v_relation, 'INSERT')
        OR NOT has_column_privilege(current_user, v_relation, 'id', 'SELECT')) THEN
      RAISE EXCEPTION 'Migration executor lacks INSERT or RETURNING id privileges on public.activity_logs.';
    END IF;
    IF v_table IN ('profiles', 'user_roles') AND NOT has_table_privilege(current_user, v_relation, 'SELECT') THEN
      RAISE EXCEPTION 'Migration executor lacks SELECT on public.%.', v_table;
    END IF;
    IF NOT v_bypass_rls AND (v_owner <> v_executor OR v_force_rls) THEN
      RAISE EXCEPTION 'Migration executor cannot bypass RLS for public.% without weakening its policy.', v_table;
    END IF;
  END LOOP;

  FOREACH v_table IN ARRAY ARRAY['project_reports', 'photo_albums', 'videos', 'gallery_images'] LOOP
    v_relation := to_regclass(format('public.%I', v_table));
    IF v_relation IS NULL OR NOT has_table_privilege(current_user, v_relation, 'SELECT') THEN
      RAISE EXCEPTION 'Migration executor cannot inspect deletion dependencies in public.%.', v_table;
    END IF;
    SELECT c.relowner, c.relforcerowsecurity INTO v_owner, v_force_rls
    FROM pg_class c WHERE c.oid = v_relation;
    IF NOT v_bypass_rls AND (v_owner <> v_executor OR v_force_rls) THEN
      RAISE EXCEPTION 'Migration executor cannot inspect RLS-protected dependencies in public.%.', v_table;
    END IF;
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='id' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='actor_id' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='action' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='entity_type' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='entity_id' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='created_at' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='details' AND atttypid='jsonb'::regtype AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.activity_logs'::regclass AND attname='created_at' AND atttypid='timestamptz'::regtype AND attnotnull AND NOT attisdropped)
     OR NOT EXISTS (
       SELECT 1 FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum
       WHERE d.adrelid='public.activity_logs'::regclass AND a.attname='id' AND NOT a.attisdropped
     )
     OR NOT EXISTS (
       SELECT 1 FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum
       WHERE d.adrelid='public.activity_logs'::regclass AND a.attname='created_at'
         AND pg_get_expr(d.adbin,d.adrelid) IN ('now()','CURRENT_TIMESTAMP')
     )
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='is_active' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.profiles'::regclass AND attname='account_status' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.user_roles'::regclass AND attname='user_id' AND NOT attisdropped)
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.user_roles'::regclass AND attname='role' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'Required audit or active-admin identity columns are missing.';
  END IF;
END;
$$;

-- Fail closed if any CMS target's current foreign-key graph differs from the
-- reviewed schema. The catalog action codes below correspond to NO ACTION for
-- both UPDATE and DELETE, SIMPLE match, validated, non-deferrable constraints.
DO $$
DECLARE
  v_target record;
  v_target_oid oid;
  v_target_id_attnum smallint;
BEGIN
  FOR v_target IN
    SELECT target_table FROM (VALUES
      ('projects'), ('news'), ('events'), ('photo_albums'), ('gallery_images'),
      ('videos'), ('awards'), ('annual_audit_reports'), ('homepage_slides'),
      ('management_team'), ('site_page_sections')
    ) AS targets(target_table)
  LOOP
    v_target_oid := to_regclass(format('public.%I', v_target.target_table));
    SELECT attnum INTO v_target_id_attnum FROM pg_attribute
    WHERE attrelid = v_target_oid AND attname = 'id' AND atttypid = 'uuid'::regtype AND NOT attisdropped;
    IF v_target_oid IS NULL OR v_target_id_attnum IS NULL THEN
      RAISE EXCEPTION 'CMS target public.% or its UUID id column is missing during FK audit.', v_target.target_table;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM pg_constraint c
      JOIN pg_class src ON src.oid = c.conrelid
      JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
      WHERE c.contype = 'f' AND c.confrelid = v_target_oid
        AND NOT EXISTS (
          SELECT 1 FROM (VALUES
            ('projects','project_reports','project_reports_project_id_fkey','project_id'),
            ('events','photo_albums','photo_albums_event_id_fkey','event_id'),
            ('events','videos','videos_event_id_fkey','event_id'),
            ('photo_albums','gallery_images','gallery_images_album_id_fkey','album_id')
          ) AS expected(target_table, source_table, constraint_name, source_column)
          JOIN pg_attribute source_att
            ON source_att.attrelid = src.oid AND source_att.attname = expected.source_column AND NOT source_att.attisdropped
          WHERE expected.target_table = v_target.target_table
            AND expected.source_table = src.relname
            AND src_ns.nspname = 'public'
            AND c.conname = expected.constraint_name
            AND c.conkey = ARRAY[source_att.attnum]::smallint[]
            AND c.confkey = ARRAY[v_target_id_attnum]::smallint[]
            AND c.confupdtype = 'a' AND c.confdeltype = 'a' AND c.confmatchtype = 's'
            AND c.convalidated AND NOT c.condeferrable AND NOT c.condeferred
        )
    ) THEN
      RAISE EXCEPTION 'Unexpected or unreviewed foreign key references CMS target public.%; migration stopped.', v_target.target_table;
    END IF;

    IF EXISTS (
      SELECT 1 FROM (VALUES
        ('projects','project_reports','project_reports_project_id_fkey','project_id'),
        ('events','photo_albums','photo_albums_event_id_fkey','event_id'),
        ('events','videos','videos_event_id_fkey','event_id'),
        ('photo_albums','gallery_images','gallery_images_album_id_fkey','album_id')
      ) AS expected(target_table, source_table, constraint_name, source_column)
      WHERE expected.target_table = v_target.target_table
        AND NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class src ON src.oid = c.conrelid
          JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
          JOIN pg_attribute source_att
            ON source_att.attrelid = src.oid AND source_att.attname = expected.source_column AND NOT source_att.attisdropped
          WHERE c.contype = 'f' AND c.confrelid = v_target_oid
            AND src_ns.nspname = 'public' AND src.relname = expected.source_table
            AND c.conname = expected.constraint_name
            AND c.conkey = ARRAY[source_att.attnum]::smallint[]
            AND c.confkey = ARRAY[v_target_id_attnum]::smallint[]
            AND c.confupdtype = 'a' AND c.confdeltype = 'a' AND c.confmatchtype = 's'
            AND c.convalidated AND NOT c.condeferrable AND NOT c.condeferred
        )
    ) THEN
      RAISE EXCEPTION 'A reviewed foreign-key dependency for CMS target public.% is missing or has changed.', v_target.target_table;
    END IF;
  END LOOP;
END;
$$;

CREATE TABLE public.admin_content_delete_confirmations (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_type text NOT NULL,
  record_id uuid NOT NULL,
  action text NOT NULL CHECK (action = 'permanent_delete'),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (content_type IN (
    'home_sections', 'about_sections', 'projects', 'news', 'events',
    'photo_albums', 'gallery_images', 'videos', 'awards',
    'annual_audit_reports', 'homepage_slides', 'management_team',
    'page_mission_vision_sections', 'page_objectives_sections', 'page_structure_sections',
    'page_welfare_sections', 'page_timely_justice_sections', 'page_membership_sections',
    'page_join_sections', 'page_activities_sections', 'page_donate_sections', 'page_contact_sections'
  ))
);

CREATE INDEX admin_content_delete_confirmations_expiry_idx
  ON public.admin_content_delete_confirmations (expires_at);
CREATE UNIQUE INDEX admin_content_delete_confirmations_target_actor_uidx
  ON public.admin_content_delete_confirmations (actor_id, content_type, record_id, action);

ALTER TABLE public.admin_content_delete_confirmations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_content_delete_confirmations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.admin_content_delete_confirmations TO service_role;

DO $$
DECLARE
  v_relation oid := 'public.admin_content_delete_confirmations'::regclass;
  v_owner oid;
  v_service oid;
BEGIN
  SELECT relowner INTO v_owner FROM pg_class WHERE oid = v_relation;
  SELECT oid INTO v_service FROM pg_roles WHERE rolname = 'service_role';
  IF NOT (SELECT rolbypassrls FROM pg_roles WHERE oid = v_service) THEN
    RAISE EXCEPTION 'service_role must bypass RLS for the policy-free server-only confirmation table.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) acl
    WHERE c.oid = v_relation
      AND acl.grantee <> v_owner
      AND (acl.grantee <> v_service
        OR acl.privilege_type NOT IN ('SELECT','INSERT','DELETE')
        OR acl.is_grantable)
  ) THEN
    RAISE EXCEPTION 'Unexpected direct table privilege or grant option exists on confirmation storage.';
  END IF;
  IF has_table_privilege('anon', v_relation, 'SELECT')
     OR has_table_privilege('anon', v_relation, 'INSERT')
     OR has_table_privilege('anon', v_relation, 'UPDATE')
     OR has_table_privilege('anon', v_relation, 'DELETE')
     OR has_table_privilege('authenticated', v_relation, 'SELECT')
     OR has_table_privilege('authenticated', v_relation, 'INSERT')
     OR has_table_privilege('authenticated', v_relation, 'UPDATE')
     OR has_table_privilege('authenticated', v_relation, 'DELETE') THEN
    RAISE EXCEPTION 'Client roles have effective access to confirmation storage.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles r
    WHERE r.oid <> v_owner AND r.oid <> v_service AND NOT r.rolsuper
      AND (has_table_privilege(r.oid, v_relation, 'SELECT')
        OR has_table_privilege(r.oid, v_relation, 'INSERT')
        OR has_table_privilege(r.oid, v_relation, 'UPDATE')
        OR has_table_privilege(r.oid, v_relation, 'DELETE'))
  ) THEN
    RAISE EXCEPTION 'An unexpected custom role has effective access to confirmation storage.';
  END IF;
  IF has_table_privilege('service_role', v_relation, 'UPDATE')
     OR has_table_privilege('service_role', v_relation, 'TRUNCATE')
     OR has_table_privilege('service_role', v_relation, 'REFERENCES') THEN
    RAISE EXCEPTION 'service_role has unnecessary UPDATE/TRUNCATE/REFERENCES on confirmation storage.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_attribute a
    CROSS JOIN LATERAL aclexplode(a.attacl) acl
    WHERE a.attrelid = v_relation AND NOT a.attisdropped AND a.attacl IS NOT NULL
      AND acl.grantee <> v_owner
      AND (acl.grantee <> v_service OR acl.privilege_type NOT IN ('SELECT','INSERT','DELETE') OR acl.is_grantable)
  ) THEN
    RAISE EXCEPTION 'Unexpected column-level privilege or grant option exists on confirmation storage.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = v_relation) THEN
    RAISE EXCEPTION 'Client-facing or other policy exists on server-only confirmation storage.';
  END IF;
END;
$$;

CREATE FUNCTION public.admin_permanently_delete_content(
  p_actor_id uuid,
  p_content_type text,
  p_record_id uuid,
  p_token_hash text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_table text;
  v_page_slug text;
  v_confirmation_actor uuid;
  v_locked_id uuid;
  v_deleted_id uuid;
  v_log_id uuid;
  v_target_oid oid;
  v_target_id_attnum smallint;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Service role required.';
  END IF;
  IF p_actor_id IS NULL OR p_record_id IS NULL
     OR p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid permanent-delete confirmation.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.id = p_actor_id AND p.is_active IS TRUE
      AND p.account_status = 'active' AND r.role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Active Super Admin required.';
  END IF;

  CASE p_content_type
    WHEN 'home_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'home';
    WHEN 'about_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'about';
    WHEN 'page_mission_vision_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'mission-vision';
    WHEN 'page_objectives_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'objectives';
    WHEN 'page_structure_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'structure';
    WHEN 'page_welfare_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'welfare';
    WHEN 'page_timely_justice_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'timely-justice';
    WHEN 'page_membership_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'membership';
    WHEN 'page_join_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'join';
    WHEN 'page_activities_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'activities';
    WHEN 'page_donate_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'donate';
    WHEN 'page_contact_sections' THEN v_table := 'site_page_sections'; v_page_slug := 'contact';
    WHEN 'projects' THEN v_table := 'projects';
    WHEN 'news' THEN v_table := 'news';
    WHEN 'events' THEN v_table := 'events';
    WHEN 'photo_albums' THEN v_table := 'photo_albums';
    WHEN 'gallery_images' THEN v_table := 'gallery_images';
    WHEN 'videos' THEN v_table := 'videos';
    WHEN 'awards' THEN v_table := 'awards';
    WHEN 'annual_audit_reports' THEN v_table := 'annual_audit_reports';
    WHEN 'homepage_slides' THEN v_table := 'homepage_slides';
    WHEN 'management_team' THEN v_table := 'management_team';
    ELSE RAISE EXCEPTION 'Unsupported CMS content type.';
  END CASE;

  v_target_oid := to_regclass(format('public.%I', v_table));
  SELECT attnum INTO v_target_id_attnum FROM pg_attribute
  WHERE attrelid = v_target_oid AND attname = 'id' AND atttypid = 'uuid'::regtype AND NOT attisdropped;
  IF v_target_oid IS NULL OR v_target_id_attnum IS NULL THEN
    RAISE EXCEPTION 'CMS deletion target or UUID identity column is missing.';
  END IF;

  -- DELETE ... RETURNING consumes the token. Any later error rolls the whole
  -- RPC transaction back, including this consumption and the target deletion.
  DELETE FROM public.admin_content_delete_confirmations c
  WHERE c.token_hash = p_token_hash
    AND c.actor_id = p_actor_id
    AND c.content_type = p_content_type
    AND c.record_id = p_record_id
    AND c.action = 'permanent_delete'
    AND c.expires_at > clock_timestamp()
  RETURNING c.actor_id INTO v_confirmation_actor;
  IF NOT FOUND OR v_confirmation_actor IS DISTINCT FROM p_actor_id THEN
    RAISE EXCEPTION 'Confirmation is invalid, expired, reused, or bound to another record.';
  END IF;

  IF v_page_slug IS NULL THEN
    EXECUTE format('SELECT id FROM public.%I WHERE id = $1 FOR UPDATE', v_table)
      INTO v_locked_id USING p_record_id;
  ELSE
    EXECUTE format('SELECT id FROM public.%I WHERE id = $1 AND page_slug = $2 FOR UPDATE', v_table)
      INTO v_locked_id USING p_record_id, v_page_slug;
  END IF;
  IF v_locked_id IS NULL THEN
    RAISE EXCEPTION 'Content record was not found.';
  END IF;

  -- Audit every FK targeting this table, not merely rows that currently have
  -- dependents. Newly-added, removed, deferrable, invalid, CASCADE, SET NULL,
  -- RESTRICT, or otherwise changed constraints reject deletion until reviewed.
  IF EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class src ON src.oid = c.conrelid
    JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
    WHERE c.contype = 'f' AND c.confrelid = v_target_oid
      AND NOT EXISTS (
        SELECT 1 FROM (VALUES
          ('projects','project_reports','project_reports_project_id_fkey','project_id'),
          ('events','photo_albums','photo_albums_event_id_fkey','event_id'),
          ('events','videos','videos_event_id_fkey','event_id'),
          ('photo_albums','gallery_images','gallery_images_album_id_fkey','album_id')
        ) AS expected(target_table, source_table, constraint_name, source_column)
        JOIN pg_attribute source_att
          ON source_att.attrelid = src.oid AND source_att.attname = expected.source_column AND NOT source_att.attisdropped
        WHERE expected.target_table = v_table AND expected.source_table = src.relname
          AND src_ns.nspname = 'public' AND c.conname = expected.constraint_name
          AND c.conkey = ARRAY[source_att.attnum]::smallint[]
          AND c.confkey = ARRAY[v_target_id_attnum]::smallint[]
          AND c.confupdtype = 'a' AND c.confdeltype = 'a' AND c.confmatchtype = 's'
          AND c.convalidated AND NOT c.condeferrable AND NOT c.condeferred
      )
  ) THEN
    RAISE EXCEPTION 'Deletion rejected: target public.% has an unknown or changed foreign-key dependency.', v_table;
  END IF;
  IF EXISTS (
    SELECT 1 FROM (VALUES
      ('projects','project_reports','project_reports_project_id_fkey','project_id'),
      ('events','photo_albums','photo_albums_event_id_fkey','event_id'),
      ('events','videos','videos_event_id_fkey','event_id'),
      ('photo_albums','gallery_images','gallery_images_album_id_fkey','album_id')
    ) AS expected(target_table, source_table, constraint_name, source_column)
    WHERE expected.target_table = v_table
      AND NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class src ON src.oid = c.conrelid
        JOIN pg_namespace src_ns ON src_ns.oid = src.relnamespace
        JOIN pg_attribute source_att
          ON source_att.attrelid = src.oid AND source_att.attname = expected.source_column AND NOT source_att.attisdropped
        WHERE c.contype = 'f' AND c.confrelid = v_target_oid
          AND src_ns.nspname = 'public' AND src.relname = expected.source_table
          AND c.conname = expected.constraint_name
          AND c.conkey = ARRAY[source_att.attnum]::smallint[]
          AND c.confkey = ARRAY[v_target_id_attnum]::smallint[]
          AND c.confupdtype = 'a' AND c.confdeltype = 'a' AND c.confmatchtype = 's'
          AND c.convalidated AND NOT c.condeferrable AND NOT c.condeferred
      )
  ) THEN
    RAISE EXCEPTION 'Deletion rejected: a reviewed foreign-key dependency for public.% is missing or changed.', v_table;
  END IF;

  IF p_content_type = 'projects' AND EXISTS (SELECT 1 FROM public.project_reports WHERE project_id = p_record_id) THEN
    RAISE EXCEPTION 'Project has dependent reports; archive it or remove dependencies first.';
  ELSIF p_content_type = 'events' AND (
    EXISTS (SELECT 1 FROM public.photo_albums WHERE event_id = p_record_id)
    OR EXISTS (SELECT 1 FROM public.videos WHERE event_id = p_record_id)
  ) THEN
    RAISE EXCEPTION 'Event has dependent content; archive it or remove dependencies first.';
  ELSIF p_content_type = 'photo_albums' AND EXISTS (SELECT 1 FROM public.gallery_images WHERE album_id = p_record_id) THEN
    RAISE EXCEPTION 'Album has gallery images; archive it or remove dependencies first.';
  END IF;

  IF v_page_slug IS NULL THEN
    EXECUTE format('DELETE FROM public.%I WHERE id = $1 RETURNING id', v_table)
      INTO v_deleted_id USING p_record_id;
  ELSE
    EXECUTE format('DELETE FROM public.%I WHERE id = $1 AND page_slug = $2 RETURNING id', v_table)
      INTO v_deleted_id USING p_record_id, v_page_slug;
  END IF;
  IF v_deleted_id IS NULL THEN
    RAISE EXCEPTION 'Content record could not be deleted.';
  END IF;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    p_actor_id,
    'content.delete.' || p_content_type,
    'public.' || v_table,
    p_record_id,
    jsonb_build_object('content_type', p_content_type, 'confirmation_action', 'permanent_delete')
  )
  RETURNING id INTO v_log_id;
  IF v_log_id IS NULL THEN
    RAISE EXCEPTION 'Permanent deletion audit record was not created.';
  END IF;

  RETURN v_deleted_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_permanently_delete_content(uuid,text,uuid,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_permanently_delete_content(uuid,text,uuid,text)
  TO service_role;

DO $$
DECLARE
  v_oid oid := to_regprocedure('public.admin_permanently_delete_content(uuid,text,uuid,text)')::oid;
  v_owner oid;
  v_service oid;
  v_table text;
  v_relation oid;
  v_table_owner oid;
  v_force_rls boolean;
  v_bypass_rls boolean;
BEGIN
  IF v_oid IS NULL THEN RAISE EXCEPTION 'Permanent-delete RPC was not created.'; END IF;
  SELECT proowner INTO v_owner FROM pg_proc WHERE oid = v_oid;
  SELECT oid INTO v_service FROM pg_roles WHERE rolname = 'service_role';
  SELECT (rolbypassrls OR rolsuper) INTO v_bypass_rls FROM pg_roles WHERE oid = v_owner;
  IF v_owner <> (SELECT oid FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'The new deletion RPC owner differs from its migration executor.';
  END IF;
  FOREACH v_table IN ARRAY ARRAY[
    'projects', 'news', 'events', 'photo_albums', 'gallery_images', 'videos',
    'awards', 'annual_audit_reports', 'homepage_slides', 'management_team',
    'site_page_sections', 'activity_logs', 'profiles', 'user_roles',
    'project_reports', 'admin_content_delete_confirmations'
  ] LOOP
    v_relation := to_regclass(format('public.%I', v_table));
    SELECT relowner, relforcerowsecurity INTO v_table_owner, v_force_rls FROM pg_class WHERE oid = v_relation;
    IF v_table = 'activity_logs' THEN
      IF NOT has_table_privilege(v_owner, v_relation, 'INSERT')
         OR NOT has_column_privilege(v_owner, v_relation, 'id', 'SELECT') THEN
        RAISE EXCEPTION 'Permanent-delete function owner lacks INSERT/RETURNING id on public.activity_logs.';
      END IF;
    ELSIF v_table IN ('profiles', 'user_roles', 'project_reports') THEN
      IF NOT has_table_privilege(v_owner, v_relation, 'SELECT') THEN
        RAISE EXCEPTION 'Permanent-delete function owner lacks SELECT on public.%.', v_table;
      END IF;
    ELSIF NOT has_table_privilege(v_owner, v_relation, 'SELECT') OR NOT has_table_privilege(v_owner, v_relation, 'DELETE') THEN
      RAISE EXCEPTION 'Permanent-delete function owner lacks SELECT/DELETE on public.%.', v_table;
    END IF;
    IF NOT v_bypass_rls AND (v_table_owner <> v_owner OR v_force_rls) THEN
      RAISE EXCEPTION 'Permanent-delete function owner cannot access public.% under its current RLS configuration.', v_table;
    END IF;
  END LOOP;
  FOREACH v_table IN ARRAY ARRAY['photo_albums','videos','gallery_images'] LOOP
    v_relation := to_regclass(format('public.%I',v_table));
    IF NOT has_table_privilege(v_owner,v_relation,'SELECT') THEN
      RAISE EXCEPTION 'Permanent-delete function owner lacks SELECT on dependency table public.%.',v_table;
    END IF;
  END LOOP;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE')
     OR NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'Permanent-delete RPC EXECUTE privileges are not service_role-only.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_roles r
    WHERE r.oid <> v_owner
      AND r.oid <> v_service
      AND NOT r.rolsuper
      AND r.rolname NOT IN ('anon', 'authenticated')
      AND has_function_privilege(r.oid, v_oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'An unexpected custom role has effective EXECUTE on the permanent-delete RPC.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
    WHERE p.oid = v_oid
      AND acl.privilege_type = 'EXECUTE'
      AND acl.grantee <> v_owner
      AND (acl.grantee <> v_service OR acl.is_grantable)
  ) THEN
    RAISE EXCEPTION 'Unexpected direct EXECUTE or grant-option ACL exists on the permanent-delete RPC.';
  END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN
    RAISE EXCEPTION 'Permanent-delete RPC must be SECURITY DEFINER.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = v_oid
      AND p.proconfig @> ARRAY['search_path=pg_catalog, public, auth']::text[]
  ) THEN
    RAISE EXCEPTION 'Permanent-delete RPC does not have the expected secure search_path.';
  END IF;
END;
$$;

COMMIT;
