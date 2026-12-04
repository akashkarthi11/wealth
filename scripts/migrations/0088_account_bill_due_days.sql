-- 0088 (owner request 2026-12-01): the bill date and the payment due date of a card or loan account, each a day of the month (1 to 31; in a shorter month the last day).
-- Both are optional and set by the account's owner. Additive only: two nullable columns on wealth_accounts, no data change.
ALTER TABLE wealth_accounts
  ADD COLUMN IF NOT EXISTS bill_day smallint CHECK (bill_day BETWEEN 1 AND 31),
  ADD COLUMN IF NOT EXISTS due_day  smallint CHECK (due_day BETWEEN 1 AND 31);
