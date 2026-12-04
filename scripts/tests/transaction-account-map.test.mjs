import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

// The two account-mapping queries are read from the BSS source, so what is tested is what runs.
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
  return constant(name).replace(/\?/g, () => `$${++n}`).replace(/CAST\(\$(\d+) AS UUID\)/g, '$$$1::uuid');
};

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const user = async email => (await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ($1, 'x') RETURNING id`, [email]))[0].id;
  const account = async (uid, key) => (await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, masked_identifier, currency, balance_status)
    VALUES ($1, $2, 'HDFC Bank', 'Card', 'credit_card', 'credit_card', '9229', 'INR', 'unknown') RETURNING id`, [uid, key]))[0].id;
  const tx = (uid, ref, accountId) => a.query(`INSERT INTO wealth_transactions(user_id, kind, category, description, amount, account, account_id, occurred_on, external_ref)
    VALUES ($1, 'expense', 'Bank alert', 'ROW', 10, '', $2, '2026-11-20', $3)`, [uid, accountId, ref]);
  return { a, user, account, tx };
};

test('a transaction saved without an account is given one by its reference, once, and only for its own user', async () => {
  const { a, user, account, tx } = await built();
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  const mine = await account(me, 'k1');
  const theirs = await account(other, 'k2');
  await tx(me, 'gmail:aaa', null);
  await tx(me, 'gmail:bbb', mine);
  await tx(other, 'gmail:aaa', null);

  const give = (uid, ref, acc) => a.query(sql('ASSIGN_TRANSACTION_ACCOUNT') + ' RETURNING 1', [acc, uid, ref]);
  assert.equal((await give(me, 'gmail:aaa', mine)).length, 1, 'the row without an account got it');
  assert.equal((await give(me, 'gmail:aaa', mine)).length, 0, 'a second time changes nothing: it has one now');
  assert.equal((await give(me, 'gmail:bbb', mine)).length, 0, 'a row that already has an account is left alone');
  const [theirRow] = await a.query(`SELECT account_id FROM wealth_transactions WHERE user_id = $1 AND external_ref = 'gmail:aaa'`, [other]);
  assert.equal(theirRow.account_id, null, "another user's row with the same reference is untouched");
  assert.equal((await give(other, 'gmail:aaa', theirs)).length, 1);
});

test('an account belongs to a user only when it is theirs', async () => {
  const { a, user, account } = await built();
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  const mine = await account(me, 'k1');
  const count = async (uid, acc) => Number((await a.query(sql('COUNT_USER_ACCOUNT'), [uid, acc]))[0].count);
  assert.equal(await count(me, mine), 1);
  assert.equal(await count(other, mine), 0);
});
