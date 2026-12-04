-- 0089 (owner request 2026-12-01): the credit limit, the billed amount (the last bill) and the unbilled amount (spent since the bill) of a credit card, kept on the account itself,
-- with the moment the owner or a statement last set them. All optional and never negative. Additive only: four nullable columns on wealth_accounts, no data change.
ALTER TABLE wealth_accounts
  ADD COLUMN IF NOT EXISTS credit_limit        numeric(18,2) CHECK (credit_limit >= 0),
  ADD COLUMN IF NOT EXISTS billed_amount       numeric(18,2) CHECK (billed_amount >= 0),
  ADD COLUMN IF NOT EXISTS unbilled_amount     numeric(18,2) CHECK (unbilled_amount >= 0),
  ADD COLUMN IF NOT EXISTS card_amounts_as_of  timestamptz;
