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

test('0075: INDstocks is one per-user provider row, off, with no key, and no other provider changes', async () => {
  const a = await built();
  const rows = await a.query(`SELECT provider, label, scope, enabled, base_url, credential_enc, key_hint FROM wealth_connections WHERE provider = 'indstocks'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].scope, 'user');
  assert.equal(rows[0].enabled, false, 'off until an admin switches it on');
  assert.equal(rows[0].base_url, 'https://api.indstocks.com');
  assert.equal(rows[0].credential_enc, null, 'the main table holds config only, never a key');
  assert.equal(rows[0].key_hint, null);
  const others = await a.query(`SELECT provider FROM wealth_connections WHERE provider NOT LIKE 'gmail%' AND provider <> 'indstocks' ORDER BY provider`);
  assert.deepEqual(others.map(r => r.provider), ['angel-one', 'anthropic', 'gemini', 'yahoo']);
});

test('0075: a user can keep an INDstocks token of their own, one per user, removed with the user', async () => {
  const a = await built();
  const user = (await a.query(`INSERT INTO wealth_users(email, password_hash, role) VALUES ('t@example.com', 'x', 'user') RETURNING id`))[0].id;
  await a.query(`INSERT INTO wealth_user_connections(user_id, provider, credential_enc) VALUES ($1, 'indstocks', 'enc')`, [user]);
  await assert.rejects(a.query(`INSERT INTO wealth_user_connections(user_id, provider, credential_enc) VALUES ($1, 'indstocks', 'enc2')`, [user]));
  await a.query(`DELETE FROM wealth_users WHERE id = $1`, [user]);
  assert.equal((await a.query(`SELECT 1 FROM wealth_user_connections WHERE provider = 'indstocks'`)).length, 0);
});

test('0075 can be applied twice', async () => {
  const a = await built();
  const sql = (await import('node:fs')).readFileSync(new URL('../migrations/0075_indstocks_connection.sql', import.meta.url), 'utf8');
  await a.exec(sql);
  assert.equal((await a.query(`SELECT 1 FROM wealth_connections WHERE provider = 'indstocks'`)).length, 1);
});
