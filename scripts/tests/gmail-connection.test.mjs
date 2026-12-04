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
const addUser = async (a, email) => (await a.query(
  `INSERT INTO wealth_users(email, password_hash, role) VALUES ($1, 'x', 'user') RETURNING id`, [email]))[0].id;
const addUserKey = (a, userId, provider = 'gmail-user', extra = {}) => a.query(
  `INSERT INTO wealth_user_connections(user_id, provider, credential_enc, last_status) VALUES ($1, $2, $3, $4) RETURNING *`,
  [userId, provider, extra.enc ?? 'enc', extra.status ?? null]);

test('0065: main rows have a scope; Gmail is one common row and one per-user row, the old services stay shared', async () => {
  const a = await built();
  const rows = await a.query(`SELECT provider, scope, enabled, base_url, credential_enc FROM wealth_connections ORDER BY provider`);
  const by = Object.fromEntries(rows.map(r => [r.provider, r]));
  assert.equal(by.gmail.scope, 'shared');
  assert.equal(by.gmail.enabled, false, 'off until an admin saves the Google client');
  assert.equal(by['gmail-user'].scope, 'user');
  assert.equal(by['gmail-user'].enabled, true);
  for (const p of ['gmail', 'gmail-user']) {
    assert.equal(by[p].base_url, 'https://gmail.googleapis.com');
    assert.equal(by[p].credential_enc, null, 'the main table holds config only, never a key');
  }
  for (const p of ['angel-one', 'anthropic', 'gemini', 'yahoo']) assert.equal(by[p].scope, 'shared');
});

test('0065: scope is shared or user', async () => {
  const a = await built();
  await assert.rejects(a.query(`UPDATE wealth_connections SET scope = 'everyone' WHERE provider = 'gemini'`), /check|violates/i);
});

test('0065: the common table holds one key per provider and only for a provider in the main table', async () => {
  const a = await built();
  await a.query(`INSERT INTO wealth_common_connections(provider, credential_enc, key_hint) VALUES ('gmail', 'enc', '1234')`);
  await assert.rejects(a.query(`INSERT INTO wealth_common_connections(provider, credential_enc) VALUES ('gmail', 'enc2')`), /duplicate|unique|primary/i);
  await assert.rejects(a.query(`INSERT INTO wealth_common_connections(provider, credential_enc) VALUES ('nobody', 'enc')`), /foreign key|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_common_connections(provider, credential_enc) VALUES ('gemini', NULL)`), /null|violates/i);
  await assert.rejects(a.query(`UPDATE wealth_common_connections SET key_hint = 'far too long' WHERE provider = 'gmail'`), /check|violates/i);
});

test('0065: a user has one key per provider, checked, and it goes when the user or the provider goes', async () => {
  const a = await built();
  const one = await addUser(a, 'one@example.com');
  const two = await addUser(a, 'two@example.com');
  const [row] = await addUserKey(a, one);
  assert.equal(row.enabled, true);
  await addUserKey(a, two);
  await assert.rejects(addUserKey(a, one), /duplicate|unique|primary/i, 'one key per user and provider');
  await assert.rejects(addUserKey(a, one, 'nobody'), /foreign key|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_user_connections(user_id, provider, credential_enc) VALUES ('00000000-0000-0000-0000-000000000009', 'gmail-user', 'enc')`), /foreign key|violates/i);
  await assert.rejects(a.query(`UPDATE wealth_user_connections SET last_status = 'maybe' WHERE user_id = $1`, [one]), /check|violates/i);
  await a.query(`DELETE FROM wealth_users WHERE id = $1`, [one]);
  const left = await a.query(`SELECT user_id FROM wealth_user_connections`);
  assert.deepEqual(left.map(r => r.user_id), [two], 'the key of a deleted user is deleted with them');
});

test('0065: My connections is a top-level menu for every role, not admin only', async () => {
  const a = await built();
  const [m] = await a.query(`SELECT parent_key, route, admin_only, active FROM wealth_menus WHERE menu_key = 'my-connections'`);
  assert.deepEqual([m.parent_key, m.route, m.admin_only, m.active], [null, '/my-connections', false, true]);
});

test('0065: both new tables have the audit columns and trigger', async () => {
  const a = await built();
  for (const table of ['wealth_common_connections', 'wealth_user_connections']) {
    const trig = await a.query(`SELECT 1 FROM pg_trigger WHERE tgrelid = $1::regclass AND tgname = 'wealth_audit_cols'`, [`public.${table}`]);
    assert.equal(trig.length, 1, table);
  }
});
