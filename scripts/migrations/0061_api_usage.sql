-- API usage (owner request 2026-11-27): how many calls our own APIs (kind 'internal') and the outside APIs we call (kind 'external') had each day.
-- The BSS counts in memory, adds to Redis, and saves here every few minutes. One row per day, kind and name; the counts are added to by each save.
-- wealth_api_usage_batch is the ledger of saves: a batch id that is already there is not added again, so a retry never counts twice. Additive only:
-- two new tables and one menu entry. Nothing is removed or rewritten.
CREATE TABLE IF NOT EXISTS wealth_api_usage (
  day           date    NOT NULL,
  kind          text    NOT NULL CHECK (kind IN ('internal', 'external')),
  name          text    NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  calls         bigint  NOT NULL DEFAULT 0 CHECK (calls >= 0),
  success       bigint  NOT NULL DEFAULT 0 CHECK (success >= 0),
  client_errors bigint  NOT NULL DEFAULT 0 CHECK (client_errors >= 0),
  failures      bigint  NOT NULL DEFAULT 0 CHECK (failures >= 0),
  total_ms      bigint  NOT NULL DEFAULT 0 CHECK (total_ms >= 0),
  crtd_dt       timestamptz NOT NULL DEFAULT now(),
  crtd_by       integer NOT NULL DEFAULT 1,
  updt_dt       timestamptz NOT NULL DEFAULT now(),
  updt_by       integer NOT NULL DEFAULT 1,
  PRIMARY KEY (day, kind, name)
);

CREATE TABLE IF NOT EXISTS wealth_api_usage_batch (
  batch_id text PRIMARY KEY CHECK (length(batch_id) BETWEEN 1 AND 200),
  saved_at timestamptz NOT NULL DEFAULT now(),
  crtd_dt  timestamptz NOT NULL DEFAULT now(),
  crtd_by  integer NOT NULL DEFAULT 1,
  updt_dt  timestamptz NOT NULL DEFAULT now(),
  updt_by  integer NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS wealth_api_usage_day_idx ON wealth_api_usage (day);

-- The API usage screen is a submenu of Settings, like Connections: a row in wealth_menus (admin only).
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('settings-api-usage', 'settings', 'API usage', '/settings/api-usage', 'Tools', 30, true, true) ON CONFLICT (menu_key) DO NOTHING;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to these tables itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_api_usage');
    PERFORM wealth_add_audit('wealth_api_usage_batch');
  END IF;
END $do$;
