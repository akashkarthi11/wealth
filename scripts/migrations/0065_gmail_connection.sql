-- 0065 (owner request 2026-11-27): connect Gmail, read bank balance alerts. Plan: docs/plans/2026-11-27-gmail-connection-plan.md. Additive only.
-- Three parts: wealth_connections stays the main table (the API config, one row per provider) and gets a scope; the one key for everyone goes in
-- wealth_common_connections; each user's own key goes in wealth_user_connections. Keys are encrypted by the BSS (AES-GCM, WEALTH_CONFIG_KEY), never read back.
-- Existing providers keep their key in wealth_connections for now; nothing is copied or removed.
ALTER TABLE wealth_connections ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'shared';
ALTER TABLE wealth_connections DROP CONSTRAINT IF EXISTS wealth_connections_scope_check;
ALTER TABLE wealth_connections ADD CONSTRAINT wealth_connections_scope_check CHECK (scope IN ('shared', 'user'));

CREATE TABLE IF NOT EXISTS wealth_common_connections (
  provider        text PRIMARY KEY REFERENCES wealth_connections(provider) ON DELETE CASCADE,
  credential_enc  text NOT NULL,
  key_hint        text CHECK (key_hint IS NULL OR length(key_hint) <= 8),
  crtd_dt         timestamptz NOT NULL DEFAULT now(),
  crtd_by         integer NOT NULL DEFAULT 1,
  updt_dt         timestamptz NOT NULL DEFAULT now(),
  updt_by         integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS wealth_user_connections (
  user_id         uuid NOT NULL REFERENCES wealth_users(id) ON DELETE CASCADE,
  provider        text NOT NULL REFERENCES wealth_connections(provider) ON DELETE CASCADE,
  credential_enc  text NOT NULL,
  key_hint        text CHECK (key_hint IS NULL OR length(key_hint) <= 8),
  enabled         boolean NOT NULL DEFAULT true,
  last_status     text CHECK (last_status IS NULL OR last_status IN ('ok', 'failed')),
  last_checked_at timestamptz,
  crtd_dt         timestamptz NOT NULL DEFAULT now(),
  crtd_by         integer NOT NULL DEFAULT 1,
  updt_dt         timestamptz NOT NULL DEFAULT now(),
  updt_by         integer NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, provider)
);

-- gmail: the Google OAuth client (one for everyone, in common). gmail-user: each user's mailbox token (in user); its app credentials come from gmail.
INSERT INTO wealth_connections (provider, label, base_url, enabled, priority, scope) VALUES
  ('gmail',      'Gmail (bank alerts)',      'https://gmail.googleapis.com', false, 1, 'shared'),
  ('gmail-user', 'Gmail mailbox (per user)', 'https://gmail.googleapis.com', true,  2, 'user')
ON CONFLICT (provider) DO NOTHING;

-- My connections: where a user connects their own services. Not admin only; a role sees it when the menus screen gives it.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('my-connections', NULL, 'My connections', '/my-connections', 'Tools', 95, false, true) ON CONFLICT (menu_key) DO NOTHING;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to these tables itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_common_connections');
    PERFORM wealth_add_audit('wealth_user_connections');
  END IF;
END $do$;
