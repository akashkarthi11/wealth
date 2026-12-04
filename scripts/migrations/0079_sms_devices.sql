-- 0079 (owner request 2026-11-28): read bank SMS like Gmail. A phone with the Wealth SMS app is linked to the user; it sends each bank SMS with its own secret token, and the SMS is read into a
-- transaction by the same import as a Gmail alert. Only the SHA-256 of the token is kept here, and the SMS text itself is never stored. Additive only: one new table.
CREATE TABLE IF NOT EXISTS wealth_sms_devices (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES wealth_users(id) ON DELETE CASCADE,
  label        text NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  token_hash   text NOT NULL CHECK (length(token_hash) BETWEEN 20 AND 100),
  last_seen_at timestamptz,
  last_read    integer NOT NULL DEFAULT 0 CHECK (last_read >= 0),
  last_saved   integer NOT NULL DEFAULT 0 CHECK (last_saved >= 0),
  revoked_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  crtd_dt      timestamptz NOT NULL DEFAULT now(),
  crtd_by      integer NOT NULL DEFAULT 1,
  updt_dt      timestamptz NOT NULL DEFAULT now(),
  updt_by      integer NOT NULL DEFAULT 1,
  CONSTRAINT wealth_sms_devices_token_uq UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS wealth_sms_devices_user_idx ON wealth_sms_devices (user_id) WHERE revoked_at IS NULL;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_sms_devices');
  END IF;
END $do$;
