-- 0097 (owner request 2026-12-02): a payment between two of the user's own accounts is its own kind, own_payment, apart from transfer (a payment to someone else). One more allowed value of wealth_transactions.kind.
ALTER TABLE wealth_transactions DROP CONSTRAINT IF EXISTS wealth_transactions_kind_check;
ALTER TABLE wealth_transactions ADD CONSTRAINT wealth_transactions_kind_check CHECK (kind = ANY (ARRAY['income'::text, 'expense'::text, 'transfer'::text, 'own_payment'::text, 'investment'::text, 'liability'::text]));
