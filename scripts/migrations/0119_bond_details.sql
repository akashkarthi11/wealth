-- 0119 (owner request 2026-12-09): what a bond is and what it pays. The fixed terms of a bond, the day a holding was bought and the
-- payout calendar of a bond holding; plus the Exa connection row (address only) the bond lookup uses. Additive only, safe to run twice.

CREATE TABLE IF NOT EXISTS wealth_bond_terms (
  instrument_id    uuid PRIMARY KEY REFERENCES wealth_instruments(id) ON DELETE CASCADE,
  issuer           text NOT NULL,
  face_value       numeric(18,2) NOT NULL CHECK (face_value > 0),
  coupon_rate      numeric(9,6) NOT NULL CHECK (coupon_rate >= 0 AND coupon_rate < 1),
  coupon_type      text NOT NULL DEFAULT 'fixed' CHECK (coupon_type IN ('fixed', 'floating', 'zero')),
  payout_frequency text NOT NULL CHECK (payout_frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'on_maturity')),
  day_count        text NOT NULL DEFAULT 'actual_actual' CHECK (day_count IN ('actual_365', 'actual_actual')),
  issue_date       date,
  maturity_date    date NOT NULL,
  repayment        text NOT NULL DEFAULT 'at_maturity' CHECK (repayment IN ('at_maturity', 'in_parts')),
  secured          boolean,
  seniority        text CHECK (seniority IS NULL OR seniority IN ('senior', 'subordinated')),
  rating           text,
  rating_agency    text,
  source_urls      text,
  confirmed_at     timestamptz
);
SELECT wealth_add_audit('wealth_bond_terms');

-- The day a holding was bought. A bond's payouts start after it.
ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS bought_on date;

CREATE TABLE IF NOT EXISTS wealth_bond_payouts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      uuid NOT NULL,
  instrument_id   uuid NOT NULL,
  due_on          date NOT NULL,
  kind            text NOT NULL CHECK (kind IN ('interest', 'principal')),
  expected_amount numeric(18,2) NOT NULL CHECK (expected_amount >= 0),
  status          text NOT NULL DEFAULT 'expected' CHECK (status IN ('expected', 'received', 'missed')),
  received_amount numeric(18,2) CHECK (received_amount IS NULL OR received_amount >= 0),
  tds_amount      numeric(18,2) CHECK (tds_amount IS NULL OR tds_amount >= 0),
  received_on     date,
  transaction_id  uuid REFERENCES wealth_transactions(id) ON DELETE SET NULL,
  FOREIGN KEY (account_id, instrument_id) REFERENCES wealth_holdings(account_id, instrument_id) ON DELETE CASCADE,
  UNIQUE (account_id, instrument_id, due_on, kind)
);
SELECT wealth_add_audit('wealth_bond_payouts');

-- The web search the bond lookup uses. The key is pasted by the owner in Settings > Connections; without it the lookup says so.
INSERT INTO wealth_connections (provider, label, base_url, enabled, priority, scope)
VALUES ('exa', 'Exa (web search)', 'https://api.exa.ai', true, 5, 'shared')
ON CONFLICT (provider) DO NOTHING;
