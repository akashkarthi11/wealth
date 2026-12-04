import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

// The overview queries are read from the BSS source, so what is tested is what runs.
const SOURCE = new URL('../../../wealth-bss-dev/src/main/java/com/wealth/bss/query/QueryConstants.java', import.meta.url);
const TEXT = fs.readFileSync(SOURCE, 'utf8');
const constant = name => {
  const start = TEXT.indexOf(`String ${name} =`);
  assert.ok(start > 0, `${name} not found`);
  const body = TEXT.slice(start + `String ${name} =`.length, TEXT.indexOf(';\n', start));
  return [...body.matchAll(/"((?:[^"\\]|\\.)*)"|\b([A-Z][A-Z0-9_]{2,})\b/g)].map(m => (m[1] !== undefined ? m[1] : constant(m[2]))).join('');
};
const sql = name => {
  let n = 0;
  return constant(name).replace(/\?/g, () => `$${++n}`).replace(/CAST\(NULLIF\(\$(\d+), ''\) AS UUID\)/g, "NULLIF($$$1, '')::uuid");
};

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const user = async email => (await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ($1, 'x') RETURNING id`, [email]))[0].id;
  const one = await user('one@example.com');
  const two = await user('two@example.com');
  await a.query(`UPDATE wealth_connections SET credential_enc = 'secret-ciphertext', key_hint = '1234', last_status = 'ok', last_checked_at = now() WHERE provider = 'gemini'`);
  await a.query(`INSERT INTO wealth_common_connections(provider, credential_enc, key_hint) VALUES ('gmail', 'common-ciphertext', 'abcd')`);
  await a.query(`INSERT INTO wealth_user_connections(user_id, provider, credential_enc, last_status) VALUES ($1, 'gmail-user', 'user-one-ciphertext', 'ok')`, [one]);
  await a.query(`INSERT INTO wealth_user_connections(user_id, provider, credential_enc, last_status) VALUES ($1, 'gmail-user', 'user-two-ciphertext', 'failed')`, [two]);
  return { a, one, two };
};

test('main: every provider with its scope, whether a key is set and its last test, never the key', async () => {
  const { a } = await built();
  const rows = await a.query(sql('OVERVIEW_MAIN_CONNECTIONS'));
  const by = Object.fromEntries(rows.map(r => [r.provider, r]));
  assert.equal(by.gemini.key_set, true);
  assert.equal(by.gemini.key_hint, '1234');
  assert.equal(by.gemini.status, 'ok');
  assert.equal(by.gmail.scope, 'shared');
  assert.equal(by['gmail-user'].scope, 'user');
  assert.equal(by.gmail.key_set, false, 'the Gmail row holds config only');
  assert.ok(!JSON.stringify(rows).includes('secret-ciphertext'), 'no key in the answer');
  assert.ok(!Object.keys(rows[0]).includes('credential_enc'));
});

test('common: the one key everyone shares, with the label and scope from the main row, never the key', async () => {
  const { a } = await built();
  const rows = await a.query(sql('OVERVIEW_COMMON_CONNECTIONS'));
  assert.deepEqual(rows.map(r => [r.provider, r.label, r.scope, r.key_set, r.key_hint]), [['gmail', 'Gmail (bank alerts)', 'shared', true, 'abcd']]);
  assert.ok(!JSON.stringify(rows).includes('common-ciphertext'));
});

test('user: every user\'s rows with their email when the filter is empty, only that user\'s when given', async () => {
  const { a, one } = await built();
  const all = await a.query(sql('OVERVIEW_USER_CONNECTIONS'), ['', '']);
  assert.deepEqual(all.map(r => [r.user_email, r.provider, r.status]), [['one@example.com', 'gmail-user', 'ok'], ['two@example.com', 'gmail-user', 'failed']]);
  const mine = await a.query(sql('OVERVIEW_USER_CONNECTIONS'), [one, one]);
  assert.deepEqual(mine.map(r => r.user_email), ['one@example.com']);
  assert.ok(!JSON.stringify(all).includes('ciphertext'), 'no key in the answer');
});
