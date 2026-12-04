// 0074: the Connection health menu is an admin-only top-level entry in Tools, right after Connections.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

test('the Connection health menu row is admin only, top level, active and sorted after Connections', async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const [row] = await a.query(`SELECT parent_key, route, menu_group, sort_order, admin_only, active FROM wealth_menus WHERE menu_key = 'connection-health'`);
  assert.deepEqual([row.parent_key, row.route, row.menu_group, row.admin_only, row.active], [null, '/connection-health', 'Tools', true, true]);
  const [mine] = await a.query(`SELECT sort_order FROM wealth_menus WHERE menu_key = 'my-connections'`);
  assert.ok(row.sort_order > mine.sort_order, 'it sits after Connections');
});
