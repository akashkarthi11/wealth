-- 0117 (owner request 2026-12-08): bonds can be held. A new asset class 'bond' and an account type 'bond' (valued by holdings, like a fund).
ALTER TABLE wealth_instruments DROP CONSTRAINT IF EXISTS wealth_instruments_asset_class_check;
ALTER TABLE wealth_instruments ADD CONSTRAINT wealth_instruments_asset_class_check CHECK (asset_class IN ('indian_equity', 'indian_mutual_fund', 'us_equity', 'us_etf', 'precious_metal', 'bond'));
INSERT INTO wealth_account_subtypes (code, category, label, valuation, sort_order) VALUES ('bond', 'INVESTMENT', 'Bonds', 'holdings', 55) ON CONFLICT (code) DO NOTHING;
