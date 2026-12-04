// 0066: one Connections page. The My connections entry is renamed and the separate Settings > Connections entry is hidden from the sidebar; nothing else changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

test('0066 renames My connections, hides Settings > Connections and leaves every other menu entry alone', async () => {
  const { a } = await freshDb();
  const all = loadMigrations(MIGRATIONS_DIR);
  await applyMigrations(a, all.filter(m => m.id < '0066'), { log: () => {} });
  const before = await a.query(`SELECT menu_key, label, route, admin_only, active FROM wealth_menus ORDER BY menu_key`);
  await applyMigrations(a, all.filter(m => m.id <= '0066_one_connections_menu'), { log: () => {} });
  const after = await a.query(`SELECT menu_key, label, route, admin_only, active FROM wealth_menus ORDER BY menu_key`);
  const by = rows => Object.fromEntries(rows.map(r => [r.menu_key, r]));
  assert.equal(by(after)['my-connections'].label, 'Connections');
  assert.equal(by(after)['my-connections'].admin_only, false, 'every user sees it');
  assert.equal(by(after)['settings-connections'].active, false);
  assert.equal(by(after)['settings-connections'].route, '/settings/connections', 'the address stays; the page redirects');
  for (const key of Object.keys(by(before))) {
    if (key === 'my-connections' || key === 'settings-connections') continue;
    assert.deepEqual(by(after)[key], by(before)[key], key + ' is unchanged');
  }
  assert.equal(after.length, before.length);
});

test('0067 shows People and Transactions in the sidebar and changes no other entry', async () => {
  const { a } = await freshDb();
  const all = loadMigrations(MIGRATIONS_DIR);
  await applyMigrations(a, all.filter(m => m.id < '0067'), { log: () => {} });
  const before = await a.query(`SELECT menu_key, label, route, admin_only, active FROM wealth_menus ORDER BY menu_key`);
  await applyMigrations(a, all, { log: () => {} });
  const after = await a.query(`SELECT menu_key, label, route, admin_only, active FROM wealth_menus ORDER BY menu_key`);
  const by = rows => Object.fromEntries(rows.map(r => [r.menu_key, r]));
  assert.equal(by(after).lending.active, true);
  assert.equal(by(after).transactions.active, true);
  for (const key of Object.keys(by(before))) if (!['lending', 'transactions'].includes(key)) assert.deepEqual(by(after)[key], by(before)[key], key + ' is unchanged');
});

test('0069 adds the Data quality menu row for every user and changes no other entry', async () => {
  const { a } = await freshDb();
  const all = loadMigrations(MIGRATIONS_DIR);
  await applyMigrations(a, all.filter(m => m.id < '0069'), { log: () => {} });
  const before = await a.query(`SELECT menu_key, label, route, admin_only, active FROM wealth_menus ORDER BY menu_key`);
  await applyMigrations(a, all, { log: () => {} });
  const after = await a.query(`SELECT menu_key, label, route, admin_only, active FROM wealth_menus ORDER BY menu_key`);
  const row = after.find(r => r.menu_key === 'data-quality');
  assert.deepEqual([row.label, row.route, row.admin_only, row.active], ['Data quality', '/data-quality', false, true]);
  assert.equal(after.length, before.length + 1);
  for (const r of before) assert.deepEqual(after.find(x => x.menu_key === r.menu_key), r);
});
