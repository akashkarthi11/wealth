-- 0066 (owner request 2026-11-27): one Connections page. "My connections" becomes "Connections" (Mine for everyone, Common as a second tab for an admin), and the
-- separate Settings > Connections entry is switched off (its address /settings/connections redirects to the Common tab). Only two menu rows change; nothing is removed.
UPDATE wealth_menus SET label = 'Connections' WHERE menu_key = 'my-connections';
UPDATE wealth_menus SET active = false WHERE menu_key = 'settings-connections';
