-- 0071 (owner request 2026-11-27): the Statement history screen (a submenu of Transactions) lists every statement received from Gmail or uploaded, with its state (opened, locked or failed).
-- The history is kept in wealth_statement_figures (no new table): four columns are added. A locked or failed statement is a row with empty figures. Existing rows are Gmail statements that opened.
-- The PDF itself is never stored. Additive only: four columns, an index and one menu row.
ALTER TABLE wealth_statement_figures ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'gmail';
ALTER TABLE wealth_statement_figures ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'opened';
ALTER TABLE wealth_statement_figures ADD COLUMN IF NOT EXISTS received_at timestamptz;
ALTER TABLE wealth_statement_figures ADD COLUMN IF NOT EXISTS file_name text;

ALTER TABLE wealth_statement_figures DROP CONSTRAINT IF EXISTS wealth_statement_figures_origin_check;
ALTER TABLE wealth_statement_figures ADD CONSTRAINT wealth_statement_figures_origin_check CHECK (origin IN ('gmail', 'upload'));
ALTER TABLE wealth_statement_figures DROP CONSTRAINT IF EXISTS wealth_statement_figures_status_check;
ALTER TABLE wealth_statement_figures ADD CONSTRAINT wealth_statement_figures_status_check CHECK (status IN ('opened', 'locked', 'failed'));
ALTER TABLE wealth_statement_figures DROP CONSTRAINT IF EXISTS wealth_statement_figures_file_name_check;
ALTER TABLE wealth_statement_figures ADD CONSTRAINT wealth_statement_figures_file_name_check CHECK (file_name IS NULL OR length(file_name) <= 200);

-- A statement's mail reference is a mail id (6 to 40 characters) or "upload:" and the start of the file's digest.
UPDATE wealth_statement_figures SET received_at = read_at WHERE received_at IS NULL;

CREATE INDEX IF NOT EXISTS wealth_statement_figures_status_idx ON wealth_statement_figures (user_id, status, read_at DESC);

INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('statement-history', 'transactions', 'Statement history', '/transactions/statements', 'Activity', 81, false, true) ON CONFLICT (menu_key) DO NOTHING;
