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
const add = (a, provider, extra = {}) => a.query(
  `INSERT INTO wealth_connections(provider, label, base_url, priority, last_status) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
  [provider, extra.label ?? 'Label', extra.base_url ?? 'https://api.example.com', extra.priority ?? 1, extra.last_status ?? null]);

test('0058: the four services the old app uses are seeded, all off with no key', async () => {
  const a = await built();
  const rows = await a.query(`SELECT provider, enabled, credential_enc, base_url FROM wealth_connections WHERE provider NOT LIKE 'gmail%' AND provider <> 'indstocks' ORDER BY provider`);
  assert.deepEqual(rows.map(r => r.provider), ['angel-one', 'anthropic', 'gemini', 'yahoo']);
  for (const r of rows) {
    assert.equal(r.enabled, false);
    assert.equal(r.credential_enc, null);
    assert.match(r.base_url, /^https:\/\//);
  }
});

test('0058: provider key, address, priority and the last test result are checked', async () => {
  const a = await built();
  await add(a, 'my-bank');
  await assert.rejects(add(a, 'My Bank'), /check|violates/i, 'key format');
  await assert.rejects(add(a, 'x'), /check|violates/i, 'key length');
  await assert.rejects(add(a, 'gemini'), /duplicate|unique|primary/i, 'one row per provider');
  await assert.rejects(add(a, 'plain', { base_url: 'ftp://example.com' }), /check|violates/i, 'http or https only');
  await assert.rejects(add(a, 'zero', { priority: 0 }), /check|violates/i, 'priority starts at 1');
  await assert.rejects(add(a, 'odd', { last_status: 'maybe' }), /check|violates/i, 'status is ok or failed');
  await assert.rejects(a.query(`UPDATE wealth_connections SET key_hint = 'far too long' WHERE provider = 'gemini'`), /check|violates/i);
});

test('0058: Connections is a submenu of Settings in the menu table, admin only', async () => {
  const a = await built();
  const [m] = await a.query(`SELECT parent_key, route, admin_only, active FROM wealth_menus WHERE menu_key = 'settings-connections'`);
  assert.deepEqual([m.parent_key, m.route, m.admin_only, m.active], ['settings', '/settings/connections', true, true]);
});

test('0058: the table has the audit columns and trigger', async () => {
  const a = await built();
  const trig = await a.query(`SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.wealth_connections'::regclass AND tgname = 'wealth_audit_cols'`);
  assert.equal(trig.length, 1);
  const [row] = await a.query(`SELECT crtd_by FROM wealth_connections WHERE provider = 'gemini'`);
  assert.equal(row.crtd_by, 1);
});
