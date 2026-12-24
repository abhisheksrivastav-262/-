BEGIN;

-- Allows an active Super Admin to attach a pending application to the same
-- already-approved member account when the verified Auth email matches. The
-- existing account role and user profile are never changed. Member/application
-- updates and their audit entry are committed atomically. Application photos
-- are referenced in place; no storage object is removed.
DO $$
BEGIN
  IF to_regrole('service_role') IS NULL THEN
    RAISE EXCEPTION 'service_role is required before Migration 020.';
  END IF;
  IF to_regclass('public.members') IS NULL
     OR to_regclass('public.membership_applications') IS NULL
     OR to_regclass('public.user_roles') IS NULL
     OR to_regclass('public.profiles') IS NULL
     OR to_regclass('public.organizational_units') IS NULL
     OR to_regclass('public.designations') IS NULL
     OR to_regclass('public.activity_logs') IS NULL THEN
    RAISE EXCEPTION 'Membership approval prerequisite tables are missing; Migration 020 stopped.';
  END IF;
  IF to_regprocedure('public.approve_application_for_existing_member_with_details(uuid,uuid,uuid,uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'The Migration 020 RPC already exists; inspect it before applying this migration.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='membership_applications'
      AND column_name='public_photo_consent'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='members'
      AND column_name='public_photo_consent'
  ) THEN
    RAISE EXCEPTION 'Migration 010 public-photo consent columns are required before Migration 020.';
  END IF;
END;
$$;

CREATE FUNCTION public.approve_application_for_existing_member_with_details(
  p_application_id uuid,
  p_actor_id uuid,
  p_unit_id uuid,
  p_designation_id uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_application public.membership_applications%ROWTYPE;
  v_member public.members%ROWTYPE;
  v_member_count integer;
  v_target_email text;
  v_actor_ok boolean;
  v_target_profile_ok boolean;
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
  IF v_application.email IS NULL OR btrim(v_application.email) = '' THEN
    RAISE EXCEPTION 'Application email is required';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles r ON r.user_id = p.id
    WHERE p.id = p_actor_id
      AND p.is_active IS TRUE
      AND p.account_status = 'active'
      AND r.role::text = 'super_admin'
  )
  INTO v_actor_ok;
  IF v_actor_ok IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Only an active Super Admin can attach an application to an existing member';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organizational_units u
    WHERE u.id = p_unit_id AND u.active IS TRUE
  ) THEN
    RAISE EXCEPTION 'An active organizational unit is required';
  END IF;
  IF v_application.assigned_unit_id IS NOT NULL
     AND v_application.assigned_unit_id <> p_unit_id THEN
    RAISE EXCEPTION 'Approval unit must match the application unit';
  END IF;
  IF p_designation_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.designations d
    WHERE d.id = p_designation_id AND d.active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Designation is not active';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.members m
  WHERE lower(btrim(m.email)) = lower(btrim(v_application.email));
  IF v_member_count <> 1 THEN
    RAISE EXCEPTION 'Exactly one existing member with the application email is required';
  END IF;

  SELECT * INTO v_member
  FROM public.members m
  WHERE lower(btrim(m.email)) = lower(btrim(v_application.email))
  FOR UPDATE;
  IF v_member.status <> 'approved' OR v_member.user_id IS NULL THEN
    RAISE EXCEPTION 'The matching member must already be approved and linked to an account';
  END IF;

  SELECT u.email INTO v_target_email
  FROM auth.users u
  WHERE u.id = v_member.user_id;
  IF v_target_email IS NULL
     OR lower(btrim(v_target_email)) <> lower(btrim(v_application.email)) THEN
    RAISE EXCEPTION 'Existing member account email does not match the application';
  END IF;
  SELECT (p.is_active IS TRUE AND p.account_status = 'active')
  INTO v_target_profile_ok
  FROM public.profiles p
  WHERE p.id = v_member.user_id
  FOR UPDATE;
  IF v_target_profile_ok IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Existing member account is missing or inactive';
  END IF;

  v_requested_no := NULLIF(btrim(v_application.requested_membership_no), '');
  IF v_requested_no IS NOT NULL AND v_member.membership_no IS NOT NULL
     AND v_requested_no <> v_member.membership_no THEN
    RAISE EXCEPTION 'Requested membership number differs from the existing member number';
  END IF;
  IF v_requested_no IS NOT NULL AND v_member.membership_no IS NULL
     AND EXISTS (SELECT 1 FROM public.members m WHERE m.membership_no = v_requested_no) THEN
    RAISE EXCEPTION 'Requested membership number is already assigned';
  END IF;

  UPDATE public.members AS existing_member
  SET unit_id = p_unit_id,
      designation_id = p_designation_id,
      full_name = v_application.full_name,
      mobile = v_application.mobile,
      email = v_application.email,
      state = v_application.state,
      district = v_application.district,
      parent_name = v_application.parent_name,
      date_of_birth = v_application.date_of_birth,
      gender = v_application.gender,
      occupation = v_application.occupation,
      education = v_application.education,
      address_line1 = v_application.address_line1,
      address_line2 = v_application.address_line2,
      tehsil = v_application.tehsil,
      block = v_application.block,
      pincode = v_application.pincode,
      referrer_name = v_application.referrer_name,
      referrer_member_no = v_application.referrer_member_no,
      photo_path = COALESCE(v_application.photo_path, existing_member.photo_path),
      membership_no = COALESCE(existing_member.membership_no, v_requested_no),
      public_directory_consent = existing_member.public_directory_consent OR v_application.public_directory_consent,
      public_directory = existing_member.public_directory OR v_application.public_directory_consent,
      public_photo_consent = existing_member.public_photo_consent OR v_application.public_photo_consent,
      public_photo = existing_member.public_photo OR v_application.public_photo_consent,
      approved_at = COALESCE(existing_member.approved_at, clock_timestamp())
  WHERE existing_member.id = v_member.id AND existing_member.user_id = v_member.user_id AND existing_member.status = 'approved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Existing approved member changed during application approval';
  END IF;

  UPDATE public.membership_applications
  SET status = 'approved',
      approval_stage = 'approved',
      reviewed_by = p_actor_id,
      reviewed_at = clock_timestamp(),
      final_reviewed_by = p_actor_id,
      final_reviewed_at = clock_timestamp()
  WHERE id = p_application_id AND status = 'pending' AND approval_stage = 'pending_admin';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application changed before final approval could be recorded';
  END IF;

  INSERT INTO public.activity_logs(
    actor_id, target_user_id, target_application_id, org_unit_id,
    action, entity_type, entity_id, details
  ) VALUES (
    p_actor_id, v_member.user_id, p_application_id, p_unit_id,
    'membership.application_linked_to_existing_member', 'members', v_member.id,
    jsonb_build_object(
      'application_id', p_application_id,
      'account_role_changed', false,
      'photo_path_updated', v_application.photo_path IS NOT NULL
    )
  );

  RETURN v_member.id;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_application_for_existing_member_with_details(uuid,uuid,uuid,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_application_for_existing_member_with_details(uuid,uuid,uuid,uuid)
  TO service_role;

COMMIT;
