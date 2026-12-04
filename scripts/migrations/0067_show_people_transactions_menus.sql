-- 0067 (owner approval 2026-11-27): People and Transactions are built, so their menu rows are shown in the sidebar (active = true). A user still sees them only when their role is given them
-- in Menus by role. Only these two rows change; nothing is removed.
UPDATE wealth_menus SET active = true WHERE menu_key IN ('lending', 'transactions');
