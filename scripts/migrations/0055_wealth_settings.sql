-- Environment settings an admin changes in the new app (Settings > Environment): where the UI finds the BFF, the BFF finds the BSS, and the BSS
-- finds Redis and Kafka. One row per setting; a missing row means "use the deployed setting". Postgres is not here: the app needs it to read this table.
-- The password is stored encrypted (AES-GCM, key from the server environment) and is never read back to a screen. Additive only: one new table.
CREATE TABLE IF NOT EXISTS wealth_settings (
  setting_key   text PRIMARY KEY CHECK (setting_key IN ('ui_to_bff', 'bff_to_bss', 'redis', 'kafka')),
  setting_value text NOT NULL CHECK (length(setting_value) BETWEEN 1 AND 300),
  username      text CHECK (username IS NULL OR length(username) <= 100),
  password_enc  text,
  crtd_dt       timestamptz NOT NULL DEFAULT now(),
  crtd_by       integer NOT NULL DEFAULT 1,
  updt_dt       timestamptz NOT NULL DEFAULT now(),
  updt_by       integer NOT NULL DEFAULT 1
);

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_settings');
  END IF;
END $do$;
