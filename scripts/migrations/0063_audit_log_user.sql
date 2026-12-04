-- 0063 (owner request 2026-11-27, "who made it"): the audit log records the user who made a change, not only the actor kind (owner / agent / cron / external).
-- Additive: one nullable column. Existing rows keep NULL (made before this). The trigger reads wealth.user_id, which the BSS sets in the same transaction as the write.
-- A cron or job write has no user (NULL, actor 'cron'). An unreadable user id is stored as NULL; auditing never blocks a write.
ALTER TABLE wealth_audit_log ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE INDEX IF NOT EXISTS wealth_audit_log_user_idx ON wealth_audit_log (user_id, at DESC);

CREATE OR REPLACE FUNCTION wealth_trg_audit() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE v_before jsonb; v_after jsonb; v_row jsonb; v_id text; v_user uuid;
BEGIN
  BEGIN
    IF TG_OP = 'UPDATE' THEN
      SELECT jsonb_object_agg(o.key, o.value), jsonb_object_agg(o.key, n.value) INTO v_before, v_after
      FROM jsonb_each(to_jsonb(OLD)) o JOIN jsonb_each(to_jsonb(NEW)) n USING (key)
      WHERE o.value IS DISTINCT FROM n.value AND o.key NOT IN ('updated_at', 'updt_dt', 'updt_by');
      IF v_before IS NULL THEN RETURN NULL; END IF;          -- nothing meaningful changed
      v_row := to_jsonb(NEW);
    ELSIF TG_OP = 'INSERT' THEN
      v_after := to_jsonb(NEW); v_row := v_after;
    ELSE
      v_before := to_jsonb(OLD); v_row := v_before;
    END IF;
    v_id := coalesce(v_row->>'id', concat_ws('/', v_row->>'account_id', v_row->>'instrument_id', v_row->>'as_of'));
    BEGIN
      v_user := NULLIF(current_setting('wealth.user_id', true), '')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_user := NULL;
    END;
    INSERT INTO wealth_audit_log (actor, action, table_name, row_id, before, after, user_id)
    VALUES (coalesce(NULLIF(current_setting('wealth.actor', true), ''), 'external'), lower(TG_OP), TG_TABLE_NAME, v_id, v_before, v_after, v_user);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'wealth audit failed on %: %', TG_TABLE_NAME, SQLERRM;   -- auditing never blocks the write
  END;
  RETURN NULL;
END $fn$;
