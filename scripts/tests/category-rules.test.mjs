// Migration 0121: category rules (a payee's category) and the category change of transactions, exercised with the statements the BSS
// runs (CategoryQueryConstants in wealth-bss, with ? written as $n). In-memory PostgreSQL only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MIGRATION_FILE, applyMigrations, findDestructiveSql } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

// Every migration in file-name order. Not loadMigrations: it stops on the two files numbered 0088.
const MIGRATIONS = readdirSync(MIGRATIONS_DIR).filter(file => MIGRATION_FILE.test(file)).sort().map(file => {
  const sql = readFileSync(MIGRATIONS_DIR + file, 'utf8');
  return { id: file.slice(0, -4), file, sql, checksum: createHash('sha256').update(sql).digest('hex') };
});
const RULES_SQL = MIGRATIONS.find(m => m.id === '0121_category_rules').sql;

const FIND_RULES = `SELECT CAST(ID AS TEXT) AS ID, PAYEE_KEY AS PAYEE, KIND, CATEGORY FROM WEALTH_CATEGORY_RULES WHERE USER_ID = CAST($1 AS UUID) ORDER BY PAYEE_KEY, KIND`;
const FIND_RULE_CATEGORY = `SELECT CATEGORY FROM WEALTH_CATEGORY_RULES WHERE USER_ID = CAST($1 AS UUID) AND PAYEE_KEY = $2 AND KIND = $3`;
const UPSERT_RULE = `INSERT INTO WEALTH_CATEGORY_RULES (USER_ID, PAYEE_KEY, KIND, CATEGORY) VALUES (CAST($1 AS UUID), $2, $3, $4)
  ON CONFLICT (USER_ID, PAYEE_KEY, KIND) DO UPDATE SET CATEGORY = EXCLUDED.CATEGORY`;
const DELETE_RULE = `DELETE FROM WEALTH_CATEGORY_RULES WHERE ID = CAST($1 AS UUID) AND USER_ID = CAST($2 AS UUID)`;
const FIND_OWN = `SELECT CAST(ID AS TEXT) AS ID, DESCRIPTION, CATEGORY, KIND FROM WEALTH_TRANSACTIONS WHERE ID = CAST($1 AS UUID) AND USER_ID = CAST($2 AS UUID)`;
const FIND_OF_KIND = `SELECT CAST(ID AS TEXT) AS ID, DESCRIPTION, CATEGORY, KIND FROM WEALTH_TRANSACTIONS WHERE USER_ID = CAST($1 AS UUID) AND KIND = $2 AND DUPLICATE_OF IS NULL`;
const SET_CATEGORY = `UPDATE WEALTH_TRANSACTIONS SET CATEGORY = $1 WHERE ID = CAST($2 AS UUID) AND USER_ID = CAST($3 AS UUID)`;

async function twoUsers() {
  const { a } = await freshDb();
  await applyMigrations(a, MIGRATIONS, { log: () => {} });
  const ids = [];
  for (const email of ['owner@example.com', 'other@example.com']) {
    ids.push((await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ($1, 'x') RETURNING id`, [email]))[0].id);
  }
  await a.exec(`SELECT set_config('wealth.actor','owner',false), set_config('wealth.user_id','${ids[0]}',false)`);
  return { a, owner: ids[0], other: ids[1] };
}

const spend = (a, user, description, category, kind = 'expense', extra = {}) => a.query(
  `INSERT INTO wealth_transactions(user_id, kind, category, description, amount, occurred_on, review_status, duplicate_of)
   VALUES ($1, $2, $3, $4, 100, '2026-12-01', 'accepted', $5) RETURNING id`, [user, kind, category, description, extra.duplicateOf ?? null]).then(r => r[0].id);

test('0121: a rule is saved once per user, payee and kind, replaced by the next save, and read back', async () => {
  const { a, owner, other } = await twoUsers();
  await a.query(UPSERT_RULE, [owner, 'swiggy order', 'expense', 'Food']);
  await a.query(UPSERT_RULE, [owner, 'swiggy order', 'expense', 'Eating out']);
  await a.query(UPSERT_RULE, [owner, 'swiggy order', 'income', 'Refund']);
  await a.query(UPSERT_RULE, [other, 'swiggy order', 'expense', 'Not yours']);
  assert.deepEqual((await a.query(FIND_RULES, [owner])).map(r => [r.payee, r.kind, r.category]),
    [['swiggy order', 'expense', 'Eating out'], ['swiggy order', 'income', 'Refund']]);
  assert.equal((await a.query(FIND_RULE_CATEGORY, [owner, 'swiggy order', 'expense']))[0].category, 'Eating out');
  assert.equal((await a.query(FIND_RULE_CATEGORY, [owner, 'zepto', 'expense'])).length, 0);
  assert.equal((await a.query(FIND_RULE_CATEGORY, [other, 'swiggy order', 'expense']))[0].category, 'Not yours');
});

test('0121: a rule is deleted only by its own user, and no transaction changes with it', async () => {
  const { a, owner, other } = await twoUsers();
  const tx = await spend(a, owner, 'SWIGGY*ORDER 1', 'Food');
  await a.query(UPSERT_RULE, [owner, 'swiggy order', 'expense', 'Food']);
  const id = (await a.query(FIND_RULES, [owner]))[0].id;
  await a.query(DELETE_RULE, [id, other]);
  assert.equal((await a.query(FIND_RULES, [owner])).length, 1);
  await a.query(DELETE_RULE, [id, owner]);
  assert.equal((await a.query(FIND_RULES, [owner])).length, 0);
  assert.equal((await a.query(FIND_OWN, [tx, owner]))[0].category, 'Food');
});

test('0121: the category of a transaction changes only for its own user, and the kind scan leaves copies and other kinds out', async () => {
  const { a, owner, other } = await twoUsers();
  const mine = await spend(a, owner, 'SWIGGY*ORDER 8841', 'Bank SMS');
  const second = await spend(a, owner, 'Swiggy*Order 9920', 'Bank alert');
  const refund = await spend(a, owner, 'Swiggy refund', 'Bank SMS', 'income');
  const copy = await spend(a, owner, 'SWIGGY*ORDER 8841', 'Bank SMS', 'expense', { duplicateOf: mine });
  const theirs = await spend(a, other, 'SWIGGY*ORDER 8841', 'Bank SMS');
  assert.deepEqual((await a.query(FIND_OF_KIND, [owner, 'expense'])).map(r => r.id).sort(), [mine, second].sort());
  assert.equal((await a.query(FIND_OWN, [theirs, owner])).length, 0);
  await a.query(SET_CATEGORY, ['Food', theirs, owner]);
  assert.equal((await a.query(FIND_OWN, [theirs, other]))[0].category, 'Bank SMS');
  await a.query(SET_CATEGORY, ['Food', mine, owner]);
  await a.query(SET_CATEGORY, ['Food', second, owner]);
  assert.deepEqual((await a.query(FIND_OWN, [mine, owner])).map(r => r.category), ['Food']);
  assert.equal((await a.query(FIND_OWN, [refund, owner]))[0].category, 'Bank SMS');
  assert.equal((await a.query(FIND_OWN, [copy, owner]))[0].category, 'Bank SMS');
});

test('0121: the checks refuse a blank payee, a long category and an unknown kind; rules go with the user', async () => {
  const { a, owner } = await twoUsers();
  await assert.rejects(a.query(UPSERT_RULE, [owner, '', 'expense', 'Food']));
  await assert.rejects(a.query(UPSERT_RULE, [owner, 'x', 'expense', 'y'.repeat(61)]));
  await assert.rejects(a.query(UPSERT_RULE, [owner, 'x', 'gift', 'Food']));
  await a.query(UPSERT_RULE, [owner, 'x', 'expense', 'Food']);
  await a.query(`DELETE FROM wealth_users WHERE id = $1`, [owner]);
  assert.equal((await a.query(`SELECT count(*)::int AS n FROM wealth_category_rules`))[0].n, 0);
});

test('0121: the table has the audit columns and trigger, the migration is safe to run twice and has nothing destructive', async () => {
  const { a, owner } = await twoUsers();
  await a.query(UPSERT_RULE, [owner, 'zepto', 'expense', 'Groceries']);
  const [row] = await a.query(`SELECT crtd_by, updt_by FROM wealth_category_rules WHERE payee_key = 'zepto'`);
  assert.ok(row.crtd_by !== null && row.updt_by !== null);
  assert.equal((await a.query(`SELECT count(*)::int AS n FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE c.relname = 'wealth_category_rules' AND NOT t.tgisinternal`))[0].n, 1);
  await a.exec(RULES_SQL);
  assert.equal((await a.query(`SELECT count(*)::int AS n FROM wealth_category_rules`))[0].n, 1);
  assert.equal(findDestructiveSql(RULES_SQL), null);
});
