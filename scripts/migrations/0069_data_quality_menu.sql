-- 0069 (owner request 2026-11-27): the Data quality screen, where a bank line that looks like a duplicate or fake waits for the user's decision. A normal menu entry for every user (it shows only
-- the user's own lines); a user sees it when their role is given it in Menus by role. One new row; nothing is removed or changed.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('data-quality', NULL, 'Data quality', '/data-quality', 'Activity', 115, false, true) ON CONFLICT (menu_key) DO NOTHING;
