-- 0120 (owner request 2026-12-09, planned, not applied until the owner says so): AI Life. It reads a user's transactions, accounts, holdings and debts, works out where the money goes by rule,
-- and an AI agent words a plan from those figures. Additive: one table and one menu row, nothing existing changes.

-- One row per plan request. At most one plan is being made per user; facts is the totals that were sent to the agent (no names, accounts or payees), plan is the checked answer.
CREATE TABLE IF NOT EXISTS wealth_life_plans (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES wealth_users(id) ON DELETE CASCADE,
  status       text NOT NULL DEFAULT 'making' CHECK (status IN ('making', 'ready', 'failed')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  made_at      timestamptz,
  facts        jsonb,
  plan         jsonb,
  model        text,
  note         text,
  crtd_dt      timestamptz NOT NULL DEFAULT now(),
  crtd_by      integer NOT NULL DEFAULT 1,
  updt_dt      timestamptz NOT NULL DEFAULT now(),
  updt_by      integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS wealth_life_plans_making_idx ON wealth_life_plans (user_id) WHERE status = 'making';
CREATE INDEX IF NOT EXISTS wealth_life_plans_user_idx ON wealth_life_plans (user_id, requested_at DESC);

INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('ai-life', NULL, 'AI Life', '/ai-life', 'Tools', 122, false, true) ON CONFLICT (menu_key) DO NOTHING;

-- The audit columns' trigger comes from 0054.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_life_plans');
  END IF;
END $do$;
