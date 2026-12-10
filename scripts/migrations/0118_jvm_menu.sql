-- 0118 (owner request 2026-12-08): Settings > JVM memory, the memory of the BSS Java process by area. Data only, safe to run twice.
-- Admin-only entries are never given to a role (0056), so no role list changes.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('settings-jvm', 'settings', 'JVM memory', '/settings/jvm', 'Tools', 110, true, true)
ON CONFLICT (menu_key) DO NOTHING;
