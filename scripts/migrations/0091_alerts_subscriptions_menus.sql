-- 0091 (owner request 2026-12-01): the Alerts and Subscriptions menus are shown. Both rows were seeded by 0056 as not active; only active changes (no row added, nothing removed).
UPDATE wealth_menus SET active = true WHERE menu_key IN ('alerts', 'subscriptions') AND active = false;
