-- Angel One needs more than one API key to sign in (client code, PIN, a TOTP secret and a MAC address), and the app now fetches its holdings into the
-- investment tables (instruments, holdings, prices). Four additive columns on wealth_connections hold what that needs: the other login values as one
-- encrypted block (same AES-GCM and key as credential_enc, never read back to a screen), the user whose accounts the fetched holdings are written to, a
-- switch for the daily automatic fetch, and the time and short result of the last fetch. Nothing is removed or rewritten.
ALTER TABLE wealth_connections ADD COLUMN IF NOT EXISTS credential_extra_enc text;
ALTER TABLE wealth_connections ADD COLUMN IF NOT EXISTS owner_user_id uuid REFERENCES wealth_users(id) ON DELETE SET NULL;
ALTER TABLE wealth_connections ADD COLUMN IF NOT EXISTS auto_fetch boolean NOT NULL DEFAULT false;
ALTER TABLE wealth_connections ADD COLUMN IF NOT EXISTS last_fetch_at timestamptz;
ALTER TABLE wealth_connections ADD COLUMN IF NOT EXISTS last_fetch_note text;

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wealth_connections_fetch_note_check' AND conrelid = 'public.wealth_connections'::regclass) THEN
    ALTER TABLE wealth_connections ADD CONSTRAINT wealth_connections_fetch_note_check CHECK (last_fetch_note IS NULL OR length(last_fetch_note) <= 200);
  END IF;
END $do$;
