-- 0072 (owner request 2026-11-27): the transaction rows read from a statement wait for the user's Accept. They are kept as one JSON array on the statement's row in wealth_statement_figures
-- (date, time, description, amount, direction), so nothing is added to Transactions until the user accepts the statement; accepting checks each row against the database, saves the new ones and
-- sends a row with a problem to the Data quality review. accepted_at is when the user accepted. The PDF itself is never stored. Additive only: two columns on an existing table.
ALTER TABLE wealth_statement_figures ADD COLUMN IF NOT EXISTS lines jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE wealth_statement_figures DROP CONSTRAINT IF EXISTS wealth_statement_figures_lines_check;
ALTER TABLE wealth_statement_figures ADD CONSTRAINT wealth_statement_figures_lines_check CHECK (jsonb_typeof(lines) = 'array');
ALTER TABLE wealth_statement_figures ADD COLUMN IF NOT EXISTS accepted_at timestamptz;
