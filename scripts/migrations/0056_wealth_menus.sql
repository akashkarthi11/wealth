-- The menus and submenus of the new app (sidebar, Settings sub-menu) and the list a role's permissions are chosen from. Until now they were written in the
-- UI code and in the BSS; now the table is the only source: add, rename, reorder, hide or move an entry here and the sidebar and the permission screen follow.
-- A role's permissions stay in wealth_role_menus.menus (a list of menu_key values; a submenu is allowed by listing its own key). Admin-only entries are
-- never given to a role: the admin sees them always. active = false hides an entry from the sidebar while its page is not built yet; it still shows on
-- the permission screen so it can be given ahead of time. Additive only: one new table with its rows.
CREATE TABLE IF NOT EXISTS wealth_menus (
  menu_key    text PRIMARY KEY CHECK (menu_key ~ '^[a-z0-9-]+$'),
  parent_key  text REFERENCES wealth_menus(menu_key),
  label       text NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  route       text NOT NULL CHECK (route ~ '^/[a-z0-9/-]*$'),
  menu_group  text NOT NULL CHECK (menu_group IN ('Money', 'Activity', 'Tools')),
  sort_order  integer NOT NULL DEFAULT 0,
  admin_only  boolean NOT NULL DEFAULT false,
  active      boolean NOT NULL DEFAULT true,
  crtd_dt     timestamptz NOT NULL DEFAULT now(),
  crtd_by     integer NOT NULL DEFAULT 1,
  updt_dt     timestamptz NOT NULL DEFAULT now(),
  updt_by     integer NOT NULL DEFAULT 1,
  CHECK (parent_key IS NULL OR parent_key <> menu_key)
);
CREATE INDEX IF NOT EXISTS wealth_menus_parent_idx ON wealth_menus (parent_key, sort_order);

-- Every entry the app has today. The first twelve are the ones a role can be given (same keys and order as the old list); the pages built so far are active.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active) VALUES
  ('overview',      NULL, 'Overview',       '/overview',      'Money',    10,  false, true),
  ('banks',         NULL, 'Banks',          '/banks',         'Money',    20,  false, true),
  ('investments',   NULL, 'Investments',    '/investments',   'Money',    30,  false, false),
  ('interest',      NULL, 'Interest',       '/interest',      'Money',    40,  false, false),
  ('rewards',       NULL, 'Rewards',        '/rewards',       'Money',    50,  false, false),
  ('lending',       NULL, 'People',         '/people',        'Money',    60,  false, false),
  ('offers',        NULL, 'Account offers', '/offers',        'Money',    70,  false, false),
  ('transactions',  NULL, 'Transactions',   '/transactions',  'Activity', 80,  false, false),
  ('alerts',        NULL, 'Alerts',         '/alerts',        'Activity', 90,  false, false),
  ('subscriptions', NULL, 'Subscriptions',  '/subscriptions', 'Activity', 100, false, false),
  ('upload',        NULL, 'Upload',         '/upload',        'Activity', 110, false, false),
  ('stock-advisor', NULL, 'Stock Advisor',  '/stock-advisor', 'Tools',    120, false, false),
  ('records',       NULL, 'Records',        '/records',       'Tools',    130, true,  true),
  ('settings',      NULL, 'Settings',       '/settings',      'Tools',    140, true,  true)
ON CONFLICT (menu_key) DO NOTHING;
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active) VALUES
  ('settings-menus',       'settings', 'Menus by role',    '/settings/menus',       'Tools', 10, true, true),
  ('settings-password',    'settings', 'Reset a password', '/settings/password',    'Tools', 20, true, true),
  ('settings-environment', 'settings', 'Environment',      '/settings/environment', 'Tools', 30, true, true)
ON CONFLICT (menu_key) DO NOTHING;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_menus');
  END IF;
END $do$;
