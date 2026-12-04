-- 0087 (owner request 2026-11-30): Transactions moves ahead of Interest in the menu.
-- Only its sort_order changes (55 -> 35, between Investments 30 and Interest 40); nothing is removed.
UPDATE wealth_menus SET sort_order = 35 WHERE menu_key = 'transactions' AND sort_order = 55;
