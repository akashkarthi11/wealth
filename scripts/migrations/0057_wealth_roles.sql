-- Roles an admin can add in the new app (Settings > Menus by role) and give to users (Settings > Users). Until now a user's role could only be 'user' or
-- 'admin' (a fixed check on wealth_users) and menus could be chosen for 'user' only (a fixed check on wealth_role_menus). The roles now live in a table, and
-- both columns link to it. 'admin' is locked: it always sees every menu and cannot be changed. Nothing is deleted: one new table, two fixed checks replaced
-- by links to it, and one menu entry for the new Users screen.
CREATE TABLE IF NOT EXISTS wealth_roles (
  role     text PRIMARY KEY CHECK (role ~ '^[a-z0-9-]{2,30}$'),
  label    text NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  locked   boolean NOT NULL DEFAULT false,
  crtd_dt  timestamptz NOT NULL DEFAULT now(),
  crtd_by  integer NOT NULL DEFAULT 1,
  updt_dt  timestamptz NOT NULL DEFAULT now(),
  updt_by  integer NOT NULL DEFAULT 1
);

INSERT INTO wealth_roles (role, label, locked) VALUES ('admin', 'Admin', true), ('user', 'User', false) ON CONFLICT (role) DO NOTHING;

ALTER TABLE wealth_users DROP CONSTRAINT IF EXISTS wealth_users_role_check;
ALTER TABLE wealth_users DROP CONSTRAINT IF EXISTS wealth_users_role_fk;
ALTER TABLE wealth_users ADD CONSTRAINT wealth_users_role_fk FOREIGN KEY (role) REFERENCES wealth_roles(role);

ALTER TABLE wealth_role_menus DROP CONSTRAINT IF EXISTS wealth_role_menus_role_check;
ALTER TABLE wealth_role_menus DROP CONSTRAINT IF EXISTS wealth_role_menus_role_fk;
ALTER TABLE wealth_role_menus ADD CONSTRAINT wealth_role_menus_role_fk FOREIGN KEY (role) REFERENCES wealth_roles(role);

-- The Users screen is a submenu of Settings, like the others: a row in wealth_menus.
INSERT INTO wealth_menus (menu_key, parent_key, label, route, menu_group, sort_order, admin_only, active)
VALUES ('settings-users', 'settings', 'Users', '/settings/users', 'Tools', 15, true, true) ON CONFLICT (menu_key) DO NOTHING;

-- The audit columns' trigger comes from 0054. Where 0054 is not applied yet it adds the trigger to this table itself when it runs.
DO $do$
BEGIN
  IF to_regprocedure('wealth_add_audit(text)') IS NOT NULL THEN
    PERFORM wealth_add_audit('wealth_roles');
  END IF;
END $do$;
