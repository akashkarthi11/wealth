-- Third-party services the new app talks to (Settings > Connections): one row per provider with its address, an API key kept encrypted, an on/off switch, a
-- priority (lower is tried first when two providers do the same job) and the result of the last Test connection. The key is encrypted by the BSS (AES-GCM,
-- key WEALTH_CONFIG_KEY) and never read back to a screen; only its last four characters are kept to recognise it. Additive only: one new table, its seed
-- rows (all off until a key is added) and one menu entry.
CREATE TABLE IF NOT EXISTS wealth_connections (
  provider        text PRIMARY KEY CHECK (provider ~ '^[a-z0-9-]{2,40}$'),
  label           text NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  base_url        text CHECK (base_url IS NULL OR (base_url ~ '^https?://' AND length(base_url) <= 200)),
  credential_enc  text,
  key_hint        text CHECK (key_hint IS NULL OR length(key_hint) <= 8),
  enabled         boolean NOT NULL DEFAULT false,
  priority        integer NOT NULL DEFAULT 1 CHECK (priority > 0),
  last_status     text CHECK (last_status IS NULL OR last_status IN ('ok', 'failed')),
  last_checked_at timestamptz,
  crtd_dt         timestamptz NOT NULL DEFAULT now(),
  crtd_by         integer NOT NULL DEFAULT 1,
  updt_dt         timestamptz NOT NULL DEFAULT now(),
  updt_by         integer NOT NULL DEFAULT 1
);

-- The services the old app already uses, off until a key is added.
INSERT INTO wealth_connections (provider, label, base_url, enabled, priority) VALUES
  ('gemini',    'Gemini (AI agents)',   'https://generativelanguage.googleapis.com', false, 1),
  ('anthropic', 'Anthropic (AI agents)', 'https://api.anthropic.com',                false, 2),
  ('angel-one', 'Angel One (broker)',   'https://apiconnect.angelone.in',            false, 1),
  ('yahoo',     'Yahoo (prices)',       'https://query1.finance.yahoo.com',          false, 1)
ON CONFLICT (provider) DO NOTHING;

-- The Connections screen is a submenu of Settings, like the others: a row in wealth_menus.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('settings-connections', 'settings', 'Connections', '/settings/connections', 'Tools', 25, true, true) ON CONFLICT (menu_key) DO NOTHING;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_connections');
  END IF;
END $do$;
