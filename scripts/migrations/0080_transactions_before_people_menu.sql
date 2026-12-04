-- 0080 (owner request 2026-11-28): Transactions moves ahead of People in the menu, so it is one of the four menus on the phone bar instead of sitting under More.
-- Only its sort_order changes (80 -> 55, between Investments 30 and People 60); nothing is removed.
UPDATE wealth_menus SET sort_order = 55 WHERE menu_key = 'transactions' AND sort_order = 80;
