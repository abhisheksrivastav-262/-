BEGIN;

-- Migration 011: allow an active Super Admin to finalize a pending application
-- from any review stage. The existing approval RPC remains unchanged and still
-- performs the authoritative member, unit, role, and membership-number checks.
-- This invoker-security wrapper is callable only through the existing
-- service_role-only grant established by Migration 010.
DO $$
DECLARE
  v_wrapper_oid oid := to_regprocedure(
    'public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)'
  )::oid;
  v_approval_oid oid := to_regprocedure(
    'public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)'
  )::oid;
  v_owner oid;
  v_service_role oid;
BEGIN
  IF v_wrapper_oid IS NULL THEN
    RAISE EXCEPTION 'Migration 010 wrapper is required before Migration 011.';
  END IF;
  IF v_approval_oid IS NULL THEN
    RAISE EXCEPTION 'The existing membership approval RPC is required before Migration 011.';
  END IF;
  IF to_regprocedure('public.super_admin_direct_approval_ready()') IS NOT NULL THEN
    RAISE EXCEPTION 'Unexpected direct-approval readiness function already exists; review it before applying Migration 011.';
  END IF;

  SELECT proowner INTO v_owner FROM pg_proc WHERE oid = v_wrapper_oid;
  IF to_regrole('service_role') IS NULL THEN
    RAISE EXCEPTION 'service_role database role is required before Migration 011.';
  END IF;
  SELECT oid INTO v_service_role FROM pg_roles WHERE rolname = 'service_role';
  IF NOT has_function_privilege('service_role', v_wrapper_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role must retain EXECUTE on the Migration 010 approval wrapper.';
  END IF;
  IF has_function_privilege('anon', v_wrapper_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_wrapper_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'Client roles must not have effective EXECUTE on the approval wrapper.';
  END IF;
  IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user)
     AND v_owner <> (SELECT oid FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'Migration executor must own the Migration 010 wrapper or be a superuser; ownership will not be changed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
    WHERE p.oid = v_wrapper_oid
      AND acl.grantee <> p.proowner
      AND (acl.grantee <> v_service_role OR acl.privilege_type <> 'EXECUTE' OR acl.is_grantable)
  ) THEN
    RAISE EXCEPTION 'Unexpected direct EXECUTE or grant-option ACL exists on the approval wrapper.';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.membership_applications', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.membership_applications', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.members', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.members', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.profiles', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.user_roles', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.activity_logs', 'INSERT')
     OR NOT has_function_privilege('service_role', v_approval_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role lacks a required privilege for secure final approval and audit logging.';
  END IF;
  IF NOT (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'service_role must bypass RLS for the existing server-only approval workflow.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='approval_stage' AND data_type='text'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='coordinator_reviewed_by'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='coordinator_reviewed_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='manager_reviewed_by'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='manager_reviewed_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='final_reviewed_by'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='final_reviewed_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='requested_membership_no'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='public_directory_consent'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='public_photo_consent'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='status'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='assigned_unit_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='profiles'
      AND column_name='is_active'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='profiles'
      AND column_name='account_status'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='membership_no'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='public_directory_consent'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='public_directory'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='public_photo_consent'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='public_photo'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='status'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='user_roles'
      AND column_name='user_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='user_roles'
      AND column_name='role'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='activity_logs'
      AND column_name='actor_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='activity_logs'
      AND column_name='target_application_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='activity_logs'
      AND column_name='org_unit_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='activity_logs'
      AND column_name='action'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='activity_logs'
      AND column_name='entity_type'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='activity_logs'
      AND column_name='entity_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='activity_logs'
      AND column_name='details'
  ) OR to_regclass('public.activity_logs') IS NULL THEN
    RAISE EXCEPTION 'Migration 008/010 approval schema prerequisites are incomplete.';
  END IF;
END;
$$;

-- A no-data readiness probe lets the server confirm this migration is present
-- before sending an Auth invitation for a direct approval attempt.
CREATE FUNCTION public.super_admin_direct_approval_ready()
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, auth
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Service role required';
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.super_admin_direct_approval_ready()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.super_admin_direct_approval_ready()
  TO service_role;

DO $$
DECLARE
  v_function_oid oid := 'public.super_admin_direct_approval_ready()'::regprocedure::oid;
  v_owner oid;
  v_service_role oid := to_regrole('service_role')::oid;
BEGIN
  SELECT proowner INTO v_owner FROM pg_proc WHERE oid = v_function_oid;
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
    WHERE p.oid = v_function_oid
      AND acl.grantee <> v_owner
      AND (acl.grantee <> v_service_role OR acl.privilege_type <> 'EXECUTE' OR acl.is_grantable)
  ) THEN
    RAISE EXCEPTION 'Unexpected direct ACL grant exists on the direct-approval readiness function.';
  END IF;
  IF has_function_privilege('anon', v_function_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_function_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'Client roles must not have effective EXECUTE on the direct-approval readiness function.';
  END IF;
  IF NOT has_function_privilege('service_role', v_function_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role must have EXECUTE on the direct-approval readiness function.';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_membership_application_with_details(
  p_application_id uuid,
  p_user_id uuid,
  p_actor_id uuid,
  p_unit_id uuid,
  p_designation_id uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_application public.membership_applications%ROWTYPE;
  v_member_id uuid;
  v_requested_no text;
  v_now timestamptz := clock_timestamp();
  v_skipped_stages text[] := ARRAY[]::text[];
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Service role required';
  END IF;

  SELECT * INTO v_application
  FROM public.membership_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND OR v_application.status <> 'pending'
     OR v_application.approval_stage NOT IN ('pending_coordinator','pending_manager','pending_admin') THEN
    RAISE EXCEPTION 'Application is not pending for final approval';
  END IF;

  -- Only an active Super Admin may skip review stages. The supplied actor ID
  -- is checked against the database; the HTTP route supplies it from the
  -- verified session, and the unchanged approval RPC independently validates it.
  IF v_application.approval_stage <> 'pending_admin' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.user_roles r ON r.user_id = p.id
      WHERE p.id = p_actor_id
        AND p.is_active IS TRUE
        AND p.account_status = 'active'
        AND r.role = 'super_admin'
    ) THEN
      RAISE EXCEPTION 'Only an active Super Admin may skip review stages';
    END IF;

    IF v_application.approval_stage = 'pending_coordinator' THEN
      v_skipped_stages := ARRAY['pending_coordinator','pending_manager'];
      UPDATE public.membership_applications
      SET coordinator_reviewed_by = p_actor_id,
          coordinator_reviewed_at = v_now,
          manager_reviewed_by = p_actor_id,
          manager_reviewed_at = v_now,
          approval_stage = 'pending_admin'
      WHERE id = p_application_id
        AND status = 'pending'
        AND approval_stage = 'pending_coordinator';
    ELSE
      v_skipped_stages := ARRAY['pending_manager'];
      UPDATE public.membership_applications
      SET manager_reviewed_by = p_actor_id,
          manager_reviewed_at = v_now,
          approval_stage = 'pending_admin'
      WHERE id = p_application_id
        AND status = 'pending'
        AND approval_stage = 'pending_manager';
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Application changed before Super Admin final approval';
    END IF;

    INSERT INTO public.activity_logs(
      actor_id, target_application_id, org_unit_id, action, entity_type, entity_id, details
    ) VALUES (
      p_actor_id, p_application_id, v_application.assigned_unit_id,
      'membership.review.stages_skipped', 'membership_applications', p_application_id,
      jsonb_build_object(
        'from_stage', v_application.approval_stage,
        'to_stage', 'pending_admin',
        'skipped_stages', v_skipped_stages
      )
    );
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

  -- The original RPC still enforces active unit, applicant/account validation,
  -- Super Admin/active-admin actor status, unit scope, and unique membership.
  -- This same transaction rolls the stage and audit updates back on any failure.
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
$$;

-- CREATE OR REPLACE preserves ownership and existing ACLs. Keep the existing
-- service_role-only ACL from Migration 010; this migration changes no grants.
COMMIT;
