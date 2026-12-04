import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

const quiet = { log: () => {} };
const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), quiet);
  return a;
};
const newUser = (a, email, role = 'user') => a.query(`INSERT INTO wealth_users(email, password_hash, role) VALUES ($1, 'x', $2) RETURNING id, role`, [email, role]);

test('0057: admin (locked) and user are seeded, and the role key and label are checked', async () => {
  const a = await built();
  const rows = await a.query(`SELECT role, label, locked FROM wealth_roles ORDER BY role`);
  assert.deepEqual(rows.map(r => [r.role, r.label, r.locked]), [['admin', 'Admin', true], ['user', 'User', false]]);
  await assert.rejects(a.query(`INSERT INTO wealth_roles(role, label) VALUES ('Bad Role', 'x')`), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_roles(role, label) VALUES ('a', 'x')`), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_roles(role, label) VALUES ('family', '')`), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_roles(role, label) VALUES ('user', 'Again')`), /duplicate|unique|primary/i);
});

test('0057: a user can have any role in the table, and only those', async () => {
  const a = await built();
  await assert.rejects(newUser(a, 'a@example.com', 'family'), /foreign|violates/i, 'the role must exist first');
  await a.query(`INSERT INTO wealth_roles(role, label) VALUES ('family', 'Family')`);
  const [u] = await newUser(a, 'a@example.com', 'family');
  assert.equal(u.role, 'family');
  const [admin] = await newUser(a, 'b@example.com', 'admin');
  assert.equal(admin.role, 'admin');
  const [def] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('c@example.com', 'x') RETURNING role`);
  assert.equal(def.role, 'user', 'the default role is still user');
});

test('0057: menus can be chosen for any existing role, not only user', async () => {
  const a = await built();
  await assert.rejects(a.query(`INSERT INTO wealth_role_menus(role, menus) VALUES ('family', ARRAY['overview'])`), /foreign|violates/i);
  await a.query(`INSERT INTO wealth_roles(role, label) VALUES ('family', 'Family')`);
  await a.query(`INSERT INTO wealth_role_menus(role, menus) VALUES ('family', ARRAY['overview','banks'])`);
  const [r] = await a.query(`SELECT menus FROM wealth_role_menus WHERE role = 'family'`);
  assert.deepEqual(r.menus, ['overview', 'banks']);
});

test('0057: the Users screen is a submenu of Settings in the menu table, admin only', async () => {
  const a = await built();
  const [m] = await a.query(`SELECT parent_key, route, admin_only, active FROM wealth_menus WHERE menu_key = 'settings-users'`);
  assert.deepEqual([m.parent_key, m.route, m.admin_only, m.active], ['settings', '/settings/users', true, true]);
});

test('0057: the table has the audit columns and trigger, and existing user roles are untouched', async () => {
  const a = await built();
  const trig = await a.query(`SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.wealth_roles'::regclass AND tgname = 'wealth_audit_cols'`);
  assert.equal(trig.length, 1);
  const [row] = await a.query(`SELECT crtd_by FROM wealth_roles WHERE role = 'admin'`);
  assert.equal(row.crtd_by, 1);
});
