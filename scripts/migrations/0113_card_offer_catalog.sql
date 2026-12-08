-- 0113 (owner approval 2026-12-06): a shared catalogue of public credit card offers, filled from the issuers' own pages. Not tied to a user or account; the owner copies an offer to a card later.
-- Every row is to_verify until the owner confirms it; source_url and last_checked_on say where and when it was read. Additive only: one new table.
CREATE TABLE IF NOT EXISTS wealth_card_offer_catalog (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank             text NOT NULL CHECK (length(btrim(bank)) BETWEEN 1 AND 80),
  card_name        text NOT NULL CHECK (length(btrim(card_name)) BETWEEN 1 AND 120),
  title            text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  merchants        text[] NOT NULL DEFAULT '{}',
  payment_mode     text NOT NULL DEFAULT 'any' CHECK (payment_mode IN ('any', 'upi', 'card')),
  weekdays         smallint[] NOT NULL DEFAULT '{}',
  benefit_type     text CHECK (benefit_type IS NULL OR benefit_type IN ('percent', 'flat', 'per_block')),
  benefit_value    numeric(12,2) CHECK (benefit_value IS NULL OR benefit_value > 0),
  block_amount     numeric(12,2) CHECK (block_amount IS NULL OR block_amount > 0),
  max_benefit      numeric(12,2) CHECK (max_benefit IS NULL OR max_benefit > 0),
  min_spend        numeric(14,2) CHECK (min_spend IS NULL OR min_spend >= 0),
  reward_unit      text NOT NULL DEFAULT 'cashback' CHECK (reward_unit IN ('cashback', 'points', 'coins', 'monies', 'coupon', 'discount')),
  period           text NOT NULL DEFAULT 'none' CHECK (period IN ('none', 'day', 'week', 'month', 'cycle', 'year')),
  period_max_uses  integer CHECK (period_max_uses IS NULL OR period_max_uses >= 1),
  valid_from       date,
  valid_to         date,
  coupon_code      text CHECK (coupon_code IS NULL OR length(coupon_code) <= 40),
  notes            text CHECK (notes IS NULL OR length(notes) <= 500),
  source_url       text NOT NULL CHECK (length(source_url) BETWEEN 8 AND 500),
  last_checked_on  date NOT NULL,
  verify_status    text NOT NULL DEFAULT 'to_verify' CHECK (verify_status IN ('to_verify', 'verified')),
  active           boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  crtd_dt          timestamptz NOT NULL DEFAULT now(),
  crtd_by          integer NOT NULL DEFAULT 1,
  updt_dt          timestamptz NOT NULL DEFAULT now(),
  updt_by          integer NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS wealth_card_offer_catalog_uq ON wealth_card_offer_catalog (lower(bank), lower(card_name), lower(title));
CREATE INDEX IF NOT EXISTS wealth_card_offer_catalog_bank_idx ON wealth_card_offer_catalog (lower(bank), lower(card_name));

DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_card_offer_catalog');
  END IF;
END $do$;
