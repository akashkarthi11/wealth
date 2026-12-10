-- 0122 (owner request 2026-12-09, "do it and push"): AI Life planner. One row per user with the answers they gave (age, goal, time, growth and the figures they confirmed).
-- Additive: one table, nothing existing changes. The user can delete the row from the screen.
CREATE TABLE IF NOT EXISTS wealth_life_answers (
  user_id uuid PRIMARY KEY REFERENCES wealth_users(id) ON DELETE CASCADE,
  answers jsonb NOT NULL,
  crtd_dt timestamptz NOT NULL DEFAULT now(),
  crtd_by integer NOT NULL DEFAULT 1,
  updt_dt timestamptz NOT NULL DEFAULT now(),
  updt_by integer NOT NULL DEFAULT 1
);

-- The audit columns' trigger comes from 0054.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_life_answers');
  END IF;
END $do$;
