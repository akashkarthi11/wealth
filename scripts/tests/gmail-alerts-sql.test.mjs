import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

// The Gmail alert queries are read from the BSS source, so what is tested is what runs. Table-name constants and other constants are resolved.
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
  const account = async (userId, bank, name, masked) => (await a.query(
    `INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status, masked_identifier)
     VALUES ($1, $2, $3, $4, 'savings', 'savings', 'INR', 'unknown', $5) RETURNING id`, [userId, `${bank}-${masked}`, bank, name, masked]))[0].id;
  return { a, user, account };
};
const insert = (a, userId, ref, extra = {}) => a.query(sql('INSERT_TRANSACTION'),
  [userId, extra.kind ?? 'expense', 'Bank alert', extra.description ?? 'SOME PAYEE', extra.amount ?? 40, extra.accountId ?? null, extra.day ?? '2026-11-22', ref]);

test('an account is found by the last four digits of its masked identifier and the bank, for that user only', async () => {
  const { a, user, account } = await built();
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  const slice = await account(me, 'slice', 'Savings', 'xx3333');
  await account(me, 'HDFC Bank', 'Savings', '••1111');
  await account(me, 'HDFC Bank', 'Salary', 'xx1111');
  await account(other, 'slice', 'Savings', 'xx3333');

  const found = await a.query(sql('FIND_ACCOUNT_IDS_BY_LAST_DIGITS'), [me, '3333', 'slice']);
  assert.deepEqual(found.map(r => r.id), [slice]);
  assert.equal((await a.query(sql('FIND_ACCOUNT_IDS_BY_LAST_DIGITS'), [me, '1111', 'HDFC'])).length, 2, 'two accounts end the same: the caller leaves it unassigned');
  assert.equal((await a.query(sql('FIND_ACCOUNT_IDS_BY_LAST_DIGITS'), [me, '9999', 'slice'])).length, 0);
  assert.equal((await a.query(sql('FIND_ACCOUNT_IDS_BY_LAST_DIGITS'), [me, '3333', 'HDFC'])).length, 0, 'the bank must match too');
});

test('a mail is saved once: the same reference is not inserted again, and it starts as pending', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  const [first] = await insert(a, me, 'gmail:m1');
  assert.equal(first.review_status, 'pending');
  assert.equal((await insert(a, me, 'gmail:m1')).length, 0, 'read again: nothing added');
  const other = await user('other@example.com');
  assert.equal((await insert(a, other, 'gmail:m1')).length, 1, 'the reference is per user');
});

test('the review list is the caller\'s pending Gmail transactions only, with the account label or Unassigned', async () => {
  const { a, user, account } = await built();
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  const slice = await account(me, 'slice', 'Savings', 'xx3333');
  await insert(a, me, 'gmail:m1', { accountId: slice, day: '2026-11-22' });
  await insert(a, me, 'gmail:m2', { day: '2026-11-23', kind: 'income', description: 'SENDER' });
  await insert(a, me, 'manual-1');
  await insert(a, other, 'gmail:m9');
  const [done] = await insert(a, me, 'gmail:m3');
  await a.query(`UPDATE wealth_transactions SET review_status = 'accepted' WHERE id = $1`, [done.id]);

  const rows = await a.query(sql('FIND_GMAIL_PENDING_TRANSACTIONS'), [me]);
  assert.deepEqual(rows.map(r => r.external_ref), ['gmail:m2', 'gmail:m1'], 'newest day first; no manual, accepted or other-user rows');
  assert.equal(rows[0].account, 'Unassigned');
  assert.equal(rows[1].account, 'Savings xx3333');
  assert.equal(rows[0].kind, 'income');
  assert.equal(rows[1].occurred_on, '2026-11-22');
});

test('a decision changes only the caller\'s pending Gmail transaction, and only once', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  const [gmail] = await insert(a, me, 'gmail:m1');
  const [manual] = await insert(a, me, 'manual-1');
  const status = async id => (await a.query(`SELECT review_status FROM wealth_transactions WHERE id = $1`, [id]))[0].review_status;

  await a.query(sql('UPDATE_GMAIL_TRANSACTION_REVIEW'), ['accepted', other, gmail.id]);
  assert.equal(await status(gmail.id), 'pending', 'another user cannot decide it');
  await a.query(sql('UPDATE_GMAIL_TRANSACTION_REVIEW'), ['accepted', me, manual.id]);
  assert.notEqual(await status(manual.id), 'accepted', 'a transaction that did not come from Gmail is not touched');
  await a.query(sql('UPDATE_GMAIL_TRANSACTION_REVIEW'), ['accepted', me, gmail.id]);
  assert.equal(await status(gmail.id), 'accepted');
  await a.query(sql('UPDATE_GMAIL_TRANSACTION_REVIEW'), ['dismissed', me, gmail.id]);
  assert.equal(await status(gmail.id), 'accepted', 'a decided row is not changed again');
  assert.equal((await a.query(sql('FIND_GMAIL_PENDING_TRANSACTIONS'), [me])).length, 0);
});
