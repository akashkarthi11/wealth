-- 0123 (owner request 2026-12-09): a bond that repays its principal in parts (one row per part: the day and the percent of the face value), and the fixed day of the
-- month a bond pays its interest. Additive only, safe to run twice.

CREATE TABLE IF NOT EXISTS wealth_bond_repayments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument_id uuid NOT NULL REFERENCES wealth_bond_terms(instrument_id) ON DELETE CASCADE,
  due_on        date NOT NULL,
  percent       numeric(9,6) NOT NULL CHECK (percent > 0 AND percent <= 100),
  UNIQUE (instrument_id, due_on)
);
SELECT wealth_add_audit('wealth_bond_repayments');

-- The day of the month a bond pays its interest (1 to 31; a shorter month pays on its last day). Empty: the dates are counted back from the maturity date.
ALTER TABLE wealth_bond_terms ADD COLUMN IF NOT EXISTS payout_day smallint CHECK (payout_day IS NULL OR payout_day BETWEEN 1 AND 31);
