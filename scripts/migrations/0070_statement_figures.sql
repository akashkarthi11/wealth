-- 0070 (owner request 2026-11-27): the figures read from bank statement PDFs (closing balance, total due, minimum due, limits and so on) are kept per statement,
-- so they can be shown in a table. Each bank has different figures, so all of a statement's figures are one JSON object in one column (label: value); the screen splits it
-- into columns. One row per user, mail and statement file; reading the same statement again replaces its figures. Additive only. No figure is added to any balance.
CREATE TABLE IF NOT EXISTS wealth_statement_figures (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES wealth_users(id) ON DELETE CASCADE,
  mail_ref    text NOT NULL CHECK (length(mail_ref) BETWEEN 6 AND 40),
  source      text NOT NULL CHECK (length(source) BETWEEN 1 AND 120),
  figures     jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(figures) = 'object'),
  read_at     timestamptz NOT NULL DEFAULT now(),
  crtd_dt     timestamptz NOT NULL DEFAULT now(),
  crtd_by     integer NOT NULL DEFAULT 1,
  updt_dt     timestamptz NOT NULL DEFAULT now(),
  updt_by     integer NOT NULL DEFAULT 1,
  UNIQUE (user_id, mail_ref, source)
);
CREATE INDEX IF NOT EXISTS wealth_statement_figures_user_idx ON wealth_statement_figures (user_id, read_at DESC);

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_statement_figures');
  END IF;
END $do$;
