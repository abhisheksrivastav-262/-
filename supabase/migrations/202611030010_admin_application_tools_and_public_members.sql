BEGIN;

-- Additive-only fields. Existing applicant data stays private and receives no
-- manual membership number or public-photo consent by default.
ALTER TABLE public.membership_applications
  ADD COLUMN IF NOT EXISTS requested_membership_no text,
  ADD COLUMN IF NOT EXISTS public_directory_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_photo_consent boolean NOT NULL DEFAULT false;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS public_directory_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_directory boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_photo_consent boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.membership_applications
    WHERE status = 'pending' AND requested_membership_no IS NOT NULL
    GROUP BY requested_membership_no
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate requested membership numbers exist on pending applications; review them before applying Migration 010.';
  END IF;

  IF to_regprocedure('public.approve_membership_application(uuid,uuid,uuid,uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'The existing membership approval RPC is required before Migration 010.';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS membership_applications_pending_requested_member_no_uidx
  ON public.membership_applications(requested_membership_no)
  WHERE status = 'pending' AND requested_membership_no IS NOT NULL;

-- Keep the current approval RPC unchanged. This invoker-security wrapper
-- first locks the application, calls the existing authorization-enforcing
-- approval routine, then applies only the optional number and photo consent
-- to the newly approved member in the same transaction. If any check/update
-- fails, the approval and its member insert roll back together.
CREATE OR REPLACE FUNCTION public.approve_membership_application_with_details(
  p_application_id uuid,
  p_user_id uuid,
  p_actor_id uuid,
  p_unit_id uuid,
  p_designation_id uuid
) RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog, public, auth
AS $$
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
$$;

REVOKE ALL ON FUNCTION public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_membership_application_with_details(uuid,uuid,uuid,uuid,uuid)
  TO service_role;

COMMIT;
