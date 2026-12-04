-- 0098 (owner request 2026-12-02): the Rewards menu is shown. The row was seeded by 0056 as not active; only active changes (no row added, nothing removed).
UPDATE wealth_menus SET active = true WHERE menu_key = 'rewards' AND active = false;
