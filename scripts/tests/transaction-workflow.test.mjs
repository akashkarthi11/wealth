// 0068: the workflow table for doubtful statement lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  return a;
};
const add = (a, uid, ref, extra = {}) => a.query(`INSERT INTO wealth_transaction_workflow (user_id, source_ref, occurred_on, description, amount, direction, reason, candidate_ids)
  VALUES ($1, $2, '2026-11-20', $3, $4, $5, $6, $7) ON CONFLICT (user_id, source_ref) DO NOTHING RETURNING id`,
  [uid, ref, extra.description ?? 'ORACLE SINGAPORE', extra.amount ?? '99.65', extra.direction ?? 'debit', extra.reason ?? 'possible_duplicate', extra.candidates ?? []]);

test('a doubtful line is stored once per user and statement line, with the transactions it may copy', async () => {
  const a = await built();
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('w@example.com', 'x') RETURNING id`);
  const [o] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('o@example.com', 'x') RETURNING id`);
  const [acc] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status) VALUES ($1, 'k', 'B', 'A', 'savings', 'savings', 'INR', 'unknown') RETURNING id`, [u.id]);
  const [tx] = await a.query(`INSERT INTO wealth_transactions(user_id, kind, category, description, amount, account, account_id, occurred_on) VALUES ($1, 'expense', 'Food', 'x', '99.65', '', $2, '2026-11-20') RETURNING id`, [u.id, acc.id]);

  assert.equal((await add(a, u.id, 'stmt:abc', { candidates: [tx.id] })).length, 1);
  assert.equal((await add(a, u.id, 'stmt:abc')).length, 0, 'the same line is not asked twice');
  assert.equal((await add(a, o.id, 'stmt:abc')).length, 1, 'another user may have the same reference');
  const [row] = await a.query(`SELECT status, candidate_ids FROM wealth_transaction_workflow WHERE user_id = $1`, [u.id]);
  assert.equal(row.status, 'open');
  assert.deepEqual(row.candidate_ids, [tx.id]);
});

test('the reason, direction, status and amount are checked by the table', async () => {
  const a = await built();
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('w@example.com', 'x') RETURNING id`);
  await assert.rejects(add(a, u.id, 'r1', { reason: 'because' }), /check|violates/i);
  await assert.rejects(add(a, u.id, 'r1b', { reason: 'no_account' }), /check|violates/i, 'an unplaced account is not a doubt');
  await a.query(`INSERT INTO wealth_transaction_workflow (user_id, source, source_ref, occurred_on, amount, direction, reason) VALUES ($1, 'alert', 'gmail:m1', '2026-11-20', '5', 'debit', 'suspicious')`, [u.id]);
  await assert.rejects(add(a, u.id, 'r2', { direction: 'sideways' }), /check|violates/i);
  await assert.rejects(add(a, u.id, 'r3', { amount: '0' }), /check|violates/i);
  const [one] = await add(a, u.id, 'r4');
  await assert.rejects(a.query(`UPDATE wealth_transaction_workflow SET status = 'later' WHERE id = $1`, [one.id]), /check|violates/i);
  await a.query(`UPDATE wealth_transaction_workflow SET status = 'merged', decided_at = now(), decided_by = $2 WHERE id = $1`, [one.id, u.id]);
  assert.equal((await a.query(`SELECT count(*)::int AS n FROM wealth_transaction_workflow WHERE status = 'open'`))[0].n, 1, 'only the alert line is still open');
});

// The BSS queries (QueryConstants) that find what a bank line may copy and that move a doubtful line through the workflow, on the real schema.
const MATCH = `SELECT T.ID FROM WEALTH_TRANSACTIONS T WHERE T.USER_ID = CAST($1 AS UUID) AND (CAST($2 AS UUID) IS NULL OR T.ACCOUNT_ID IS NULL OR T.ACCOUNT_ID = CAST($3 AS UUID)) AND T.AMOUNT = $4 AND T.DUPLICATE_OF IS NULL
  AND T.REVIEW_STATUS <> 'dismissed' AND T.OCCURRED_ON BETWEEN CAST($5 AS DATE) - 1 AND CAST($6 AS DATE) + 1
  AND (CASE WHEN T.KIND = 'income' OR T.CATEGORY ~* 'received' THEN 'credit' ELSE 'debit' END) = $7`;

test('a bank line matches the same amount and direction within a day on its account or an unassigned entry, and not a copy or a dismissed one', async () => {
  const a = await built();
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('m@example.com', 'x') RETURNING id`);
  const [acc] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status) VALUES ($1, 'k1', 'B', 'A', 'savings', 'savings', 'INR', 'unknown') RETURNING id`, [u.id]);
  const [acc2] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status) VALUES ($1, 'k2', 'B', 'A2', 'savings', 'savings', 'INR', 'unknown') RETURNING id`, [u.id]);
  const tx = (kind, cat, day, acct, status = 'accepted', dup = null) => a.query(`INSERT INTO wealth_transactions(user_id, kind, category, description, amount, account, account_id, occurred_on, review_status, duplicate_of) VALUES ($1, $2, $3, 'x', '99.65', '', $4, $5, $6, $7) RETURNING id`, [u.id, kind, cat, acct, day, status, dup]);
  const [same] = await tx('expense', 'Food', '2026-11-20', acc.id);
  const [dayBefore] = await tx('expense', 'Food', '2026-11-19', acc.id);
  await tx('expense', 'Food', '2026-11-17', acc.id);            // too far
  await tx('income', 'Salary', '2026-11-20', acc.id);           // other direction
  await tx('expense', 'Food', '2026-11-20', acc2.id);           // other account
  await tx('expense', 'Food', '2026-11-20', acc.id, 'dismissed');
  await tx('expense', 'Food', '2026-11-20', acc.id, 'accepted', same.id);
  const [unassigned] = await tx('expense', 'Food', '2026-11-20', null);
  const ask = (account, direction = 'debit') => a.query(MATCH, [u.id, account, account, '99.65', '2026-11-20', '2026-11-20', direction]).then(r => r.map(x => x.id).sort());
  assert.deepEqual(await ask(acc.id), [same.id, dayBefore.id, unassigned.id].sort(), 'its account, the day before, and the unassigned one');
  assert.equal((await ask(null)).length, 4, 'an unplaced line may be any account (the same, the day before, the other account, the unassigned)');
  assert.equal((await ask(acc.id, 'credit')).length, 1, 'money in matches only income');
});

test('a doubtful line is decided once: the second decision finds nothing open', async () => {
  const a = await built();
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('d@example.com', 'x') RETURNING id`);
  const [row] = await add(a, u.id, 'stmt:z');
  const decide = status => a.query(`UPDATE WEALTH_TRANSACTION_WORKFLOW SET STATUS = $1, DECIDED_AT = NOW(), DECIDED_BY = CAST($2 AS UUID), UPDT_DT = NOW() WHERE USER_ID = CAST($2 AS UUID) AND ID = CAST($3 AS UUID) AND STATUS = 'open' RETURNING ID`, [status, u.id, row.id]);
  assert.equal((await decide('accepted')).length, 1);
  assert.equal((await decide('dismissed')).length, 0, 'already decided');
  const [{ status }] = await a.query(`SELECT status FROM wealth_transaction_workflow WHERE id = $1`, [row.id]);
  assert.equal(status, 'accepted');
});
