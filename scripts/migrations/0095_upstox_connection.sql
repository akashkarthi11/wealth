-- 0095 (owner request 2026-12-02): Upstox as a per-user connection, like Angel One, INDstocks and Zerodha. Common keeps the address and the on/off switch; each user's own
-- api key, api secret, redirect URL and the day's access are kept in wealth_user_connections (encrypted by the BSS). Data only: one provider row, on from the start (nothing is called until a user saves keys).
INSERT INTO wealth_connections (provider, label, base_url, enabled, priority, scope)
VALUES ('upstox', 'Upstox (broker)', 'https://api.upstox.com', true, 4, 'user')
ON CONFLICT (provider) DO NOTHING;
