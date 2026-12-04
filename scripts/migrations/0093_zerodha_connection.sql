-- 0093 (owner request 2026-12-01): Zerodha (Kite Connect) as a per-user connection, like Angel One and INDstocks. Common keeps the address and the on/off switch; each user's own
-- api key, api secret and the day's access are kept in wealth_user_connections (encrypted by the BSS). Data only: one provider row, on from the start (nothing is called until a user saves keys).
INSERT INTO wealth_connections (provider, label, base_url, enabled, priority, scope)
VALUES ('zerodha', 'Zerodha (broker)', 'https://api.kite.trade', true, 3, 'user')
ON CONFLICT (provider) DO NOTHING;
