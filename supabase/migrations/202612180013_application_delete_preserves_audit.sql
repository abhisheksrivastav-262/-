BEGIN;

-- Allow a pending application to be removed while retaining its activity-log
-- rows. entity_id, action, and details remain available for audit; only the FK
-- pointer becomes NULL. Any unexpected FK shape fails closed.
DO $$
DECLARE
  v_activity_oid oid := to_regclass('public.activity_logs');
  v_applications_oid oid := to_regclass('public.membership_applications');
  v_target_attnum smallint;
  v_id_attnum smallint;
  v_fk record;
  v_count integer;
  v_validate_clause text;
BEGIN
  IF v_activity_oid IS NULL OR v_applications_oid IS NULL THEN
    RAISE EXCEPTION 'activity_logs and membership_applications are required before Migration 013.';
  END IF;

  SELECT attnum INTO v_target_attnum
  FROM pg_attribute
  WHERE attrelid = v_activity_oid AND attname = 'target_application_id' AND NOT attisdropped;

  SELECT attnum INTO v_id_attnum
  FROM pg_attribute
  WHERE attrelid = v_applications_oid AND attname = 'id' AND NOT attisdropped;

  IF v_target_attnum IS NULL OR v_id_attnum IS NULL THEN
    RAISE EXCEPTION 'The activity/application foreign-key columns required by Migration 013 are missing.';
  END IF;

  SELECT count(*) INTO v_count
  FROM pg_constraint c
  WHERE c.contype = 'f'
    AND c.conrelid = v_activity_oid
    AND c.confrelid = v_applications_oid
    AND c.conkey = ARRAY[v_target_attnum]::smallint[]
    AND c.confkey = ARRAY[v_id_attnum]::smallint[];

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one activity_logs.target_application_id foreign key to membership_applications.id; found %.', v_count;
  END IF;

  SELECT c.* INTO v_fk
  FROM pg_constraint c
  WHERE c.contype = 'f'
    AND c.conrelid = v_activity_oid
    AND c.confrelid = v_applications_oid
    AND c.conkey = ARRAY[v_target_attnum]::smallint[]
    AND c.confkey = ARRAY[v_id_attnum]::smallint[];

  IF v_fk.confupdtype <> 'a' OR v_fk.confmatchtype <> 's' THEN
    RAISE EXCEPTION 'Unexpected activity/application foreign-key update or match action; Migration 013 will not replace the constraint.';
  END IF;
  IF v_fk.confdeltype = 'n' THEN
    RETURN;
  END IF;
  IF v_fk.confdeltype <> 'a' THEN
    RAISE EXCEPTION 'Unexpected activity/application foreign-key actions; Migration 013 will not replace the constraint.';
  END IF;

  v_validate_clause := CASE WHEN v_fk.convalidated THEN '' ELSE ' NOT VALID' END;
  EXECUTE format('ALTER TABLE public.activity_logs DROP CONSTRAINT %I', v_fk.conname);
  EXECUTE format(
    'ALTER TABLE public.activity_logs ADD CONSTRAINT %I FOREIGN KEY (target_application_id) REFERENCES public.membership_applications(id) ON UPDATE NO ACTION ON DELETE SET NULL%s%s%s',
    v_fk.conname,
    CASE WHEN v_fk.condeferrable THEN ' DEFERRABLE' ELSE ' NOT DEFERRABLE' END,
    CASE WHEN v_fk.condeferred THEN ' INITIALLY DEFERRED' ELSE ' INITIALLY IMMEDIATE' END,
    v_validate_clause
  );
END;
$$;

COMMIT;
