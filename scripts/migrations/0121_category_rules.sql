-- 0121 (owner request 2026-12-09): a category the owner chose for a payee is used for that payee's later transactions. One row per
-- user, payee key and kind. Additive only, safe to run twice.

CREATE TABLE IF NOT EXISTS wealth_category_rules (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES wealth_users(id) ON DELETE CASCADE,
  payee_key  text NOT NULL CHECK (length(payee_key) BETWEEN 1 AND 80),
  kind       text NOT NULL CHECK (kind IN ('income', 'expense', 'transfer', 'own_payment', 'investment', 'liability')),
  category   text NOT NULL CHECK (length(category) BETWEEN 1 AND 60),
  UNIQUE (user_id, payee_key, kind)
);
SELECT wealth_add_audit('wealth_category_rules');
