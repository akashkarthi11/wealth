import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

// The dashboard queries are read from the BSS source, so what is tested is what runs.
const SOURCE = new URL('../../../wealth-bss-dev/src/main/java/com/wealth/bss/query/QueryConstants.java', import.meta.url);
const TEXT = fs.readFileSync(SOURCE, 'utf8');
const constant = name => {
  const start = TEXT.indexOf(`String ${name} =`);
  assert.ok(start > 0, `${name} not found`);
  const body = TEXT.slice(start + `String ${name} =`.length, TEXT.indexOf(';\n', start));
  return [...body.matchAll(/"((?:[^"\\]|\\.)*)"|\b([A-Z][A-Z0-9_]{2,})\b/g)].map(m => (m[1] !== undefined ? m[1].replace(/\\\\/g, '\\') : constant(m[2]))).join('');
};
const sql = name => {
  let n = 0;
  return constant(name).replace(/\?/g, () => `$${++n}`).replace(/CAST\(NULLIF\(\$(\d+), ''\) AS UUID\)/g, "NULLIF($$$1, '')::uuid").replace(/CAST\(\$(\d+) AS UUID\)/g, '$$$1::uuid');
};

// user, kind x2, account x2, from x2, to x2, search x2 (the search is the text and its LIKE pattern)
const args = (user, f = {}) => {
  const q = f.q ?? '';
  const like = q ? `%${q.toLowerCase()}%` : '';
  return [user, f.kind ?? '', f.kind ?? '', f.accountId ?? '', f.accountId ?? '', f.from ?? '', f.from ?? '', f.to ?? '', f.to ?? '', q, like];
};

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const user = async email => (await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ($1, 'x') RETURNING id`, [email]))[0].id;
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  const account = async (userId, bank, name, masked) => (await a.query(
    `INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status, masked_identifier)
     VALUES ($1, $2, $3, $4, 'savings', 'savings', 'INR', 'unknown', $5) RETURNING id`, [userId, `${bank}-${masked}`, bank, name, masked]))[0].id;
  const slice = await account(me, 'slice', 'Savings', 'xx3333');
  const add = async (userId, kind, category, description, amount, day, extra = {}) => (await a.query(
    `INSERT INTO wealth_transactions(user_id, kind, category, description, amount, occurred_on, account_id) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [userId, kind, category, description, amount, day, extra.accountId ?? null]))[0].id;
  await add(me, 'income', 'Salary', 'SALARY', 10000, '2026-10-05', { accountId: slice });
  await add(me, 'expense', 'Food', 'SWIGGY ONE', 300, '2026-10-10', { accountId: slice });
  await add(me, 'expense', 'Food', 'SWIGGY TWO', 200, '2026-11-02');
  await add(me, 'expense', 'Travel', 'TRAIN', 700, '2026-11-03', { accountId: slice });
  await add(me, 'transfer', 'Move', 'TO SAVINGS', 5000, '2026-11-04');
  const copy = await add(me, 'expense', 'Food', 'SWIGGY ONE', 300, '2026-10-10');
  await a.query(`UPDATE wealth_transactions SET duplicate_of = (SELECT id FROM wealth_transactions WHERE description = 'SWIGGY ONE' AND duplicate_of IS NULL LIMIT 1) WHERE id = $1`, [copy]);
  const gone = await add(me, 'expense', 'Food', 'DISMISSED', 999, '2026-11-05');
  await a.query(`UPDATE wealth_transactions SET review_status = 'dismissed' WHERE id = $1`, [gone]);
  await add(other, 'expense', 'Food', 'NOT MINE', 12345, '2026-11-06');
  return { a, me, slice };
};
const rows = (a, name, params) => a.query(sql(name), params);

test('the total counts money in and out over every matching row, leaving out transfers, copies and dismissed entries and other users', async () => {
  const { a, me } = await built();
  const [t] = await rows(a, 'SUMMARY_TOTAL', args(me));
  assert.equal(Number(t.incoming), 10000);
  assert.equal(Number(t.outgoing), 1200);
  assert.equal(Number(t.count), 4, 'salary, the two food rows and travel');
});

test('by category: largest outgoing first, each with what came in', async () => {
  const { a, me } = await built();
  const r = await rows(a, 'SUMMARY_BY_CATEGORY', args(me));
  assert.deepEqual(r.map(x => [x.label, Number(x.outgoing), Number(x.incoming)]), [['Travel', 700, 0], ['Food', 500, 0], ['Salary', 0, 10000]].sort((x, y) => y[1] - x[1] || y[2] - x[2]));
});

test('by category carries the kind of each category, so spending and income can be listed apart', async () => {
  const { a, me } = await built();
  const r = await rows(a, 'SUMMARY_BY_CATEGORY', args(me));
  assert.deepEqual(Object.fromEntries(r.map(x => [x.label, x.kind])), { Travel: 'expense', Food: 'expense', Salary: 'income' });
});

test('by category keeps the biggest 12 of each kind, so a long spending list does not push out investments', async () => {
  const { a, me } = await built();
  for (let i = 1; i <= 15; i++) await a.query(`INSERT INTO wealth_transactions(user_id, kind, category, description, amount, occurred_on) VALUES ($1, 'expense', $2, 'X', $3, '2026-11-07')`, [me, `Shop ${i}`, 10000 + i]);
  await a.query(`INSERT INTO wealth_transactions(user_id, kind, category, description, amount, occurred_on) VALUES ($1, 'investment', 'Funds', 'F', 1, '2026-11-07')`, [me]);
  const r = await rows(a, 'SUMMARY_BY_CATEGORY', args(me));
  assert.equal(r.filter(x => x.kind === 'expense').length, 12);
  assert.equal(r.filter(x => x.kind === 'investment').length, 1, 'the small investment is still listed');
  assert.ok(!r.some(x => x.label === 'Shop 1'), 'the smallest spending categories are cut');
});

test('by kind: one row per kind with its totals; transfers, copies and dismissed entries stay out', async () => {
  const { a, me } = await built();
  const r = await rows(a, 'SUMMARY_BY_KIND', args(me));
  assert.deepEqual(r.map(x => [x.kind, Number(x.outgoing), Number(x.incoming), Number(x.count)]), [['expense', 1200, 0, 3], ['income', 0, 10000, 1]]);
});

test('by day: yyyy-MM-dd, newest first, with what went out and came in that day', async () => {
  const { a, me } = await built();
  const r = await rows(a, 'SUMMARY_BY_DAY', args(me));
  assert.deepEqual(r.map(x => [x.label, Number(x.outgoing), Number(x.incoming)]), [['2026-11-03', 700, 0], ['2026-11-02', 200, 0], ['2026-10-10', 300, 0], ['2026-10-05', 0, 10000]]);
});

test('by day keeps only the latest 371 days', async () => {
  const { a, me } = await built();
  await a.query(`INSERT INTO wealth_transactions(user_id, kind, category, description, amount, occurred_on) SELECT $1, 'expense', 'Old', 'X', 1, DATE '2024-01-01' + g FROM generate_series(0, 399) g`, [me]);
  const r = await rows(a, 'SUMMARY_BY_DAY', args(me));
  assert.equal(r.length, 371);
  assert.equal(r[0].label, '2026-11-03', 'the newest day is first');
  assert.equal(r[370].label, '2024-02-03', 'of 404 days with transactions the oldest 33 are left out');
});

test('by category and month: one row per category, kind and month, for the 12-month trend', async () => {
  const { a, me } = await built();
  const r = await rows(a, 'SUMMARY_BY_CATEGORY_MONTH', args(me));
  const by = Object.fromEntries(r.map(x => [`${x.label}|${x.kind}|${x.period}`, [Number(x.outgoing), Number(x.incoming)]]));
  assert.deepEqual(by, { 'Food|expense|2026-10': [300, 0], 'Food|expense|2026-11': [200, 0], 'Travel|expense|2026-11': [700, 0], 'Salary|income|2026-10': [0, 10000] });
});

test('by account: the account label, or Unassigned when there is none', async () => {
  const { a, me } = await built();
  const r = await rows(a, 'SUMMARY_BY_ACCOUNT', args(me));
  const by = Object.fromEntries(r.map(x => [x.label, { out: Number(x.outgoing), inn: Number(x.incoming) }]));
  assert.deepEqual(by['Savings xx3333'], { out: 1000, inn: 10000 });
  assert.deepEqual(by.Unassigned, { out: 200, inn: 0 });
});

test('by month: yyyy-MM, newest first (the service reverses them)', async () => {
  const { a, me } = await built();
  const r = await rows(a, 'SUMMARY_BY_MONTH', args(me));
  assert.deepEqual(r.map(x => [x.label, Number(x.incoming), Number(x.outgoing)]), [['2026-11', 0, 900], ['2026-10', 10000, 300]]);
});

test('the filters narrow the dashboard like they narrow the list: kind, account, dates and search', async () => {
  const { a, me, slice } = await built();
  assert.equal(Number((await rows(a, 'SUMMARY_TOTAL', args(me, { kind: 'income' })))[0].incoming), 10000);
  assert.equal(Number((await rows(a, 'SUMMARY_TOTAL', args(me, { kind: 'expense' })))[0].outgoing), 1200);
  assert.equal(Number((await rows(a, 'SUMMARY_TOTAL', args(me, { accountId: slice })))[0].outgoing), 1000);
  assert.equal(Number((await rows(a, 'SUMMARY_TOTAL', args(me, { from: '2026-11-01' })))[0].outgoing), 900);
  assert.equal(Number((await rows(a, 'SUMMARY_TOTAL', args(me, { from: '2026-10-01', to: '2026-10-31' })))[0].count), 2);
  assert.equal(Number((await rows(a, 'SUMMARY_TOTAL', args(me, { q: 'swiggy' })))[0].outgoing), 500);
  const none = (await rows(a, 'SUMMARY_TOTAL', args(me, { q: 'nothing like this' })))[0];
  assert.equal(none.incoming, null, 'no rows: the service shows zero');
  assert.equal(Number(none.count), 0);
});
