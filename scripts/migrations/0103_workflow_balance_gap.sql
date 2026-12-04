-- 0103 (owner request 2026-12-04): a bank SMS balance that differs from Wealth's figure opens one Data quality line per account (BSS commit 12f8ce6). That line has source 'balance'
-- and reason 'balance_gap', which the checks of 0068 refused. Only the two checks are widened; no row is changed.
ALTER TABLE wealth_transaction_workflow DROP CONSTRAINT IF EXISTS wealth_transaction_workflow_source_check;
ALTER TABLE wealth_transaction_workflow ADD CONSTRAINT wealth_transaction_workflow_source_check CHECK (source IN ('alert', 'statement', 'balance'));
ALTER TABLE wealth_transaction_workflow DROP CONSTRAINT IF EXISTS wealth_transaction_workflow_reason_check;
ALTER TABLE wealth_transaction_workflow ADD CONSTRAINT wealth_transaction_workflow_reason_check CHECK (reason IN ('possible_duplicate', 'parse_unsure', 'suspicious', 'balance_gap'));
