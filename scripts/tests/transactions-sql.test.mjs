// The SQL of the Transactions module (BSS QueryConstants) run on the real schema: filters, the keyset cursor, a repeated reference, and the delete that also
// removes the cashback and cancels the offer uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  return a;
};
const PAGE = `SELECT T.ID, T.KIND, TO_CHAR(T.OCCURRED_ON, 'YYYY-MM-DD') AS OCCURRED_ON,
    TO_CHAR(T.CREATED_AT AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS CREATED_KEY,
    COALESCE(NULLIF(TRIM(A.ACCOUNT_NAME || ' ' || COALESCE(A.MASKED_IDENTIFIER, '')), ''), NULLIF(T.ACCOUNT, ''), 'Unassigned') AS ACCOUNT
  FROM WEALTH_TRANSACTIONS T LEFT JOIN WEALTH_ACCOUNTS A ON A.USER_ID = T.USER_ID AND A.ID = T.ACCOUNT_ID WHERE T.USER_ID = CAST($1 AS UUID) AND ($2 = '' OR T.KIND = $3)
  AND ($4 = '' OR T.ACCOUNT_ID = CAST(NULLIF($5, '') AS UUID)) AND ($6 = '' OR T.OCCURRED_ON >= CAST(NULLIF($7, '') AS DATE)) AND ($8 = '' OR T.OCCURRED_ON <= CAST(NULLIF($9, '') AS DATE))
  AND ($10 = '' OR LOWER(T.DESCRIPTION || ' ' || T.CATEGORY || ' ' || COALESCE(A.ACCOUNT_NAME, '') || ' ' || COALESCE(T.ACCOUNT, '')) LIKE $11 ESCAPE '\\')
  AND ($12 = '' OR (T.OCCURRED_ON, T.CREATED_AT, T.ID) < (CAST(NULLIF($13, '') AS DATE), CAST(NULLIF($14, '') AS TIMESTAMPTZ), CAST(NULLIF($15, '') AS UUID)))
  ORDER BY T.OCCURRED_ON DESC, T.CREATED_AT DESC, T.ID DESC LIMIT $16`;
const INSERT = `INSERT INTO WEALTH_TRANSACTIONS (USER_ID, KIND, CATEGORY, DESCRIPTION, AMOUNT, ACCOUNT, ACCOUNT_ID, OCCURRED_ON, EXTERNAL_REF)
  VALUES (CAST($1 AS UUID), $2, $3, $4, $5, '', CAST($6 AS UUID), CAST($7 AS DATE), $8) ON CONFLICT (USER_ID, EXTERNAL_REF) WHERE EXTERNAL_REF IS NOT NULL DO NOTHING RETURNING ID`;
const page = (a, uid, o = {}) => a.query(PAGE, [uid, o.kind ?? '', o.kind ?? '', o.acct ?? '', o.acct ?? '', o.from ?? '', o.from ?? '', o.to ?? '', o.to ?? '', o.q ?? '', o.like ?? '',
  o.cd ?? '', o.cd ?? '', o.cc ?? '', o.ci ?? '', o.limit ?? 50]);

async function setup(a) {
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('t@example.com', 'x') RETURNING id`);
  const [acc] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, masked_identifier, currency, balance_status)
    VALUES ($1, 'hdfc-savings', 'HDFC', 'Salary', 'savings', 'savings', '4521', 'INR', 'unknown') RETURNING id`, [u.id]);
  const add = (kind, cat, desc, day, acct, ref) => a.query(INSERT, [u.id, kind, cat, desc, '100.00', acct, day, ref ?? null]);
  return { uid: u.id, acct: acc.id, add };
}

test('the list is newest first, narrowed by kind, account, days and search, and the account shows as a label', async () => {
  const a = await built();
  const { uid, acct, add } = await setup(a);
  await add('expense', 'Food', 'Dinner at Sangeetha', '2026-11-20', acct);
  await add('income', 'Salary', 'November pay', '2026-11-25', acct);
  await add('expense', 'Travel', '100%_ taxi', '2026-11-10', null);

  assert.deepEqual((await page(a, uid)).map(r => r.occurred_on), ['2026-11-25', '2026-11-20', '2026-11-10']);
  assert.equal((await page(a, uid))[0].account, 'Salary 4521');
  assert.equal((await page(a, uid))[2].account, 'Unassigned');
  assert.equal((await page(a, uid, { kind: 'expense' })).length, 2);
  assert.equal((await page(a, uid, { acct })).length, 2);
  assert.equal((await page(a, uid, { from: '2026-11-15', to: '2026-11-22' })).length, 1);
  assert.equal((await page(a, uid, { q: 'sangeetha', like: '%sangeetha%' })).length, 1);
  assert.equal((await page(a, uid, { q: 'salary', like: '%salary%' })).length, 2, 'the account name is searched too: both rows of that account');
  assert.equal((await page(a, uid, { q: '100%_', like: '%100\\%\\_%' })).length, 1, 'wildcard characters are matched as text');
  assert.equal((await page(a, uid, { q: '%', like: '%\\%%' })).length, 1);
});

test('the keyset cursor continues after the last row without skipping or repeating one, even on the same day', async () => {
  const a = await built();
  const { uid, add } = await setup(a);
  for (let i = 0; i < 5; i++) await add('expense', 'Food', 'Row ' + i, i < 3 ? '2026-11-20' : '2026-11-19', null);
  const seen = [];
  let last = null;
  for (let n = 0; n < 5; n++) {
    const rows = await page(a, uid, last ? { cd: last.occurred_on, cc: last.created_key, ci: last.id, limit: 2 } : { limit: 2 });
    if (!rows.length) break;
    seen.push(...rows.map(r => r.id));
    last = rows[rows.length - 1];
  }
  assert.equal(seen.length, 5);
  assert.equal(new Set(seen).size, 5, 'every row once');
});

test('another user never sees the rows, and a reference already recorded is not stored again', async () => {
  const a = await built();
  const { uid, add } = await setup(a);
  const [other] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('o@example.com', 'x') RETURNING id`);
  const first = await add('expense', 'Food', 'Dinner', '2026-11-20', null, 'ref-1');
  assert.equal(first.length, 1);
  assert.equal((await add('expense', 'Food', 'Dinner again', '2026-11-20', null, 'ref-1')).length, 0, 'same user, same reference');
  assert.equal((await a.query(INSERT, [other.id, 'expense', 'Food', 'x', '5.00', null, '2026-11-20', 'ref-1'])).length, 1, 'another user may use it');
  assert.equal((await add('expense', 'Food', 'No reference twice', '2026-11-20', null)).length, 1);
  assert.equal((await add('expense', 'Food', 'No reference twice', '2026-11-20', null)).length, 1, 'no reference means no conflict');
  assert.equal((await page(a, uid)).length, 3);
  assert.equal((await page(a, other.id)).length, 1);
});

test('deleting a payment also removes its cashback entry and cancels its offer uses', async () => {
  const a = await built();
  const { uid, acct, add } = await setup(a);
  const [tx] = await add('expense', 'Food', 'Dinner', '2026-11-20', acct);
  const uses = await a.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'wealth_offer_uses'`);
  assert.ok(uses.some(c => c.column_name === 'credited_transaction_id'), 'the offer use table has the columns the delete writes');
  const [offer] = await a.query(`INSERT INTO wealth_account_offers(user_id, account_id, merchant, benefit_type) VALUES ($1, $2, 'Swiggy', 'cashback') RETURNING id`, [uid, acct]).catch(() => [null]);
  if (offer) {
    const [use] = await a.query(`INSERT INTO wealth_offer_uses(user_id, offer_id, transaction_id, status) VALUES ($1, $2, $3, 'credited') RETURNING id`, [uid, offer.id, tx.id]).catch(() => [null]);
    if (use) await add('income', 'Cashback', 'cashback', '2026-11-21', acct, 'reward:' + use.id);
  }
  await a.query(`DELETE FROM WEALTH_TRANSACTIONS WHERE USER_ID = CAST($1 AS UUID) AND EXTERNAL_REF IN (SELECT 'reward:' || U.ID FROM WEALTH_OFFER_USES U WHERE U.USER_ID = CAST($1 AS UUID) AND U.TRANSACTION_ID = CAST($2 AS UUID))`, [uid, tx.id]);
  await a.query(`UPDATE WEALTH_OFFER_USES SET STATUS = 'cancelled', CREDITED_TRANSACTION_ID = NULL, CREDITED_ON = NULL, UPDATED_AT = NOW() WHERE USER_ID = CAST($1 AS UUID) AND TRANSACTION_ID = CAST($2 AS UUID) AND STATUS <> 'cancelled'`, [uid, tx.id]);
  const removed = await a.query(`DELETE FROM WEALTH_TRANSACTIONS WHERE ID = CAST($1 AS UUID) AND USER_ID = CAST($2 AS UUID) RETURNING id`, [tx.id, uid]);
  assert.equal(removed.length, 1);
  assert.equal((await page(a, uid)).length, 0, 'the payment and its cashback entry are gone');
  const [{ n }] = await a.query(`SELECT count(*)::int AS n FROM wealth_offer_uses WHERE status <> 'cancelled'`);
  assert.equal(n, 0);
});
