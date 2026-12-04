-- 0074 (owner request 2026-11-27): a new admin menu "Connection health": the status of every connection (last test, on/off, key), how many API calls each has had, and the system health. Data only: one menu row.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('connection-health', NULL, 'Connection health', '/connection-health', 'Tools', 96, true, true) ON CONFLICT (menu_key) DO NOTHING;
