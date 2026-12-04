-- 0092 (owner request 2026-12-01): a savings account that shares its balance with a credit card (Roarbank / Unity SFB shows card limit + savings as one figure).
-- combined_card_id points at that card account; the bank's figure less the card's available credit is the savings part. Additive only: one nullable column, no data change.
ALTER TABLE wealth_accounts
  ADD COLUMN IF NOT EXISTS combined_card_id uuid REFERENCES wealth_accounts(id);
