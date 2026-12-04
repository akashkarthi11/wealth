-- 0075 (owner request 2026-11-27): INDstocks (INDmoney broker) as a per-user connection. Common keeps the address and the on/off switch; each user's own API token is kept in
-- wealth_user_connections (encrypted by the BSS). Data only: one provider row, off until an admin switches it on. Plan: docs/plans/2026-11-27-indstocks-connection-plan.md.
INSERT INTO wealth_connections (provider, label, base_url, enabled, priority, scope)
VALUES ('indstocks', 'INDstocks (broker)', 'https://api.indstocks.com', false, 2, 'user')
ON CONFLICT (provider) DO NOTHING;
