-- 0068 (owner request 2026-11-27): a workflow table for bank transactions, read from mail alerts or statements, that are in doubt (they look like a duplicate or fake, or the reader was not sure of them).
-- A line in doubt is NOT a transaction yet: it waits here, on the Data quality screen, until the user decides (merge into the one it copies, accept as new, or dismiss). Lines with no doubt go straight to
-- wealth_transactions, and lines that clearly repeat one are not stored at all. Additive: one new table. Nothing is removed or rewritten.
CREATE TABLE IF NOT EXISTS wealth_transaction_workflow (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES wealth_users(id),
  source        text NOT NULL DEFAULT 'statement' CHECK (source IN ('alert', 'statement')),
  source_ref    text NOT NULL CHECK (length(source_ref) BETWEEN 1 AND 200),
  occurred_on   date NOT NULL,
  description   text NOT NULL DEFAULT '' CHECK (length(description) <= 300),
  amount        numeric(16,2) NOT NULL CHECK (amount > 0),
  direction     text NOT NULL CHECK (direction IN ('debit', 'credit')),
  account_id    uuid,
  account_hint  text CHECK (account_hint IS NULL OR length(account_hint) <= 40),
  reason        text NOT NULL CHECK (reason IN ('possible_duplicate', 'parse_unsure', 'suspicious')),
  candidate_ids uuid[] NOT NULL DEFAULT '{}',
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'merged', 'accepted', 'dismissed')),
  decided_at    timestamptz,
  decided_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  crtd_dt       timestamptz NOT NULL DEFAULT now(),
  crtd_by       integer NOT NULL DEFAULT 1,
  updt_dt       timestamptz NOT NULL DEFAULT now(),
  updt_by       integer NOT NULL DEFAULT 1,
  CONSTRAINT wealth_transaction_workflow_ref_uq UNIQUE (user_id, source_ref)
);

CREATE INDEX IF NOT EXISTS wealth_transaction_workflow_open_idx ON wealth_transaction_workflow (user_id, occurred_on DESC) WHERE status = 'open';

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_transaction_workflow');
  END IF;
END $do$;
