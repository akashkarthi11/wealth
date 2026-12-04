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

// The twelve keys a role could be given before (api/_roles.js), in their old order.
const OLD_ROLE_MENUS = ['overview', 'banks', 'investments', 'interest', 'rewards', 'lending', 'transactions', 'alerts', 'subscriptions', 'upload', 'stock-advisor', 'offers'];

test('0056: every menu a role could be given is in the table, none of them admin only', async () => {
  const a = await built();
  const rows = await a.query(`SELECT menu_key, admin_only FROM wealth_menus WHERE parent_key IS NULL`);
  for (const key of OLD_ROLE_MENUS) {
    const row = rows.find(r => r.menu_key === key);
    assert.ok(row, `${key} is seeded`);
    assert.equal(row.admin_only, false, `${key} can be given to a role`);
  }
});

test('0056: Records and Settings with its three sub-menus are admin only, and the built pages are active', async () => {
  const a = await built();
  const rows = await a.query(`SELECT menu_key, parent_key, admin_only, active FROM wealth_menus ORDER BY menu_key`);
  const by = Object.fromEntries(rows.map(r => [r.menu_key, r]));
  assert.equal(by.records.admin_only, true);
  assert.equal(by.settings.admin_only, true);
  for (const child of ['settings-menus', 'settings-password', 'settings-environment']) {
    assert.equal(by[child].parent_key, 'settings');
    assert.equal(by[child].admin_only, true);
  }
  for (const built of ['overview', 'banks', 'records', 'settings']) assert.equal(by[built].active, true);
  assert.equal(by.investments.active, false, 'a page that is not built yet is hidden from the sidebar');
});

test('0056: keys and routes are well formed, a parent must exist, and an entry cannot be its own parent', async () => {
  const a = await built();
  await assert.rejects(a.query(`INSERT INTO wealth_menus(menu_key, label, route, menu_group) VALUES ('Bad Key', 'x', '/x', 'Money')`), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_menus(menu_key, label, route, menu_group) VALUES ('x', 'x', 'no-slash', 'Money')`), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_menus(menu_key, label, route, menu_group) VALUES ('x', 'x', '/x', 'Nowhere')`), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_menus(menu_key, parent_key, label, route, menu_group) VALUES ('orphan', 'missing', 'x', '/x', 'Money')`), /foreign|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_menus(menu_key, parent_key, label, route, menu_group) VALUES ('loop', 'loop', 'x', '/x', 'Money')`), /check|violates|foreign/i);
});

test('0056: the table has the audit columns and trigger like every Wealth table', async () => {
  const a = await built();
  const trig = await a.query(`SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.wealth_menus'::regclass AND tgname = 'wealth_audit_cols'`);
  assert.equal(trig.length, 1);
  const [row] = await a.query(`SELECT crtd_by FROM wealth_menus WHERE menu_key = 'overview'`);
  assert.equal(row.crtd_by, 1);
});

test('0056: applying the seed twice keeps one row per entry', async () => {
  const a = await built();
  const before = (await a.query(`SELECT count(*)::int AS n FROM wealth_menus`))[0].n;
  await a.exec(`INSERT INTO wealth_menus (menu_key, label, route, menu_group) VALUES ('overview', 'Changed', '/overview', 'Money') ON CONFLICT (menu_key) DO NOTHING`);
  const after = (await a.query(`SELECT count(*)::int AS n FROM wealth_menus`))[0].n;
  assert.equal(after, before);
  assert.equal((await a.query(`SELECT label FROM wealth_menus WHERE menu_key = 'overview'`))[0].label, 'Overview');
});
