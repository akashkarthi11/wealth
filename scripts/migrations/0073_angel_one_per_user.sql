-- 0073 (owner request 2026-11-27): Angel One is a per-user connection. Common keeps the address and the on/off and priority switches; each user's own login is kept in their own
-- connection (wealth_user_connections), saved on Connections > Mine. The login that was saved as the shared one is moved to its owner by the BSS the first time that user (or the daily run)
-- opens it, then the shared copy is emptied. Data only: no table or column changes.
UPDATE wealth_connections SET scope = 'user' WHERE provider = 'angel-one';
