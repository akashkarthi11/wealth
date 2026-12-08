-- 0111 (owner request 2026-12-06): Settings > Claude work, the list of work given to Claude agents with its status and the agents working now.
-- Data only, safe to run twice. Admin-only entries are never given to a role (0056), so no role list changes.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('settings-claude-work', 'settings', 'Claude work', '/settings/claude-work', 'Tools', 100, true, true)
ON CONFLICT (menu_key) DO NOTHING;
