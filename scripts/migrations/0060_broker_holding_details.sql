-- The Angel One holdings fetch saved only the symbol, quantity, average price and last price. Angel One also reports the ISIN and exchange of each share, the
-- product type, the quantity still in T1 settlement, the quantity pledged as collateral and its haircut, the previous close and its own profit or loss. This adds
-- nullable columns for them: the ISIN and exchange belong to the instrument, the rest to the holding. Nothing is removed or rewritten; a column stays empty
-- until the next fetch fills it.
ALTER TABLE wealth_instruments ADD COLUMN IF NOT EXISTS isin text;
ALTER TABLE wealth_instruments ADD COLUMN IF NOT EXISTS exchange text;

ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS product text;
ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS t1_quantity numeric(24,8);
ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS collateral_quantity numeric(24,8);
ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS haircut numeric(9,4);
ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS broker_close numeric(24,10);
ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS broker_pnl numeric(20,4);
ALTER TABLE wealth_holdings ADD COLUMN IF NOT EXISTS broker_pnl_percent numeric(12,4);

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wealth_holdings_broker_quantities_check' AND conrelid = 'public.wealth_holdings'::regclass) THEN
    ALTER TABLE wealth_holdings ADD CONSTRAINT wealth_holdings_broker_quantities_check
      CHECK ((t1_quantity IS NULL OR t1_quantity >= 0) AND (collateral_quantity IS NULL OR collateral_quantity >= 0) AND (broker_close IS NULL OR broker_close >= 0));
  END IF;
END $do$;
