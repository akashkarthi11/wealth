// 0063 and 0064 (owner request 2026-11-27): the audit log records who made a change, and API usage is counted per user.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

const NONE = '00000000-0000-0000-0000-000000000000';
const built = async () => {
  const { a, db } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  return { a, db };
};
const user = async (a, email) => (await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ($1, 'x') RETURNING id`, [email]))[0].id;

const addAccount = (q, owner, key) => q.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status)
  VALUES ($1, $2, 'B', 'A', 'demat_equity', 'demat_equity', 'INR', 'unknown')`, [owner, key]);

test('0063: a write made as a user leaves the audit row with that user and actor', async () => {
  const { a, db } = await built();
  const id = await user(a, 'maker@example.com');
  await db.transaction(async tx => {
    await tx.query(`SELECT set_config('wealth.actor', 'owner', true), set_config('wealth.user_id', $1, true)`, [id]);
    await addAccount(tx, id, 'k1');
  });
  const rows = await a.query(`SELECT actor, user_id, action FROM wealth_audit_log WHERE table_name = 'wealth_accounts'`);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].actor, rows[0].user_id, rows[0].action], ['owner', id, 'insert']);
});

test('0063: a cron write with no user stores no user', async () => {
  const { a, db } = await built();
  const id = await user(a, 'owner@example.com');
  await db.transaction(async tx => {
    await tx.query(`SELECT set_config('wealth.actor', 'cron', true), set_config('wealth.user_id', '', true)`);
    await addAccount(tx, id, 'k2');
  });
  const [row] = await a.query(`SELECT actor, user_id FROM wealth_audit_log WHERE table_name = 'wealth_accounts'`);
  assert.deepEqual([row.actor, row.user_id], ['cron', null]);
});

test('0063: a direct statement with nothing set is still recorded as external with no user', async () => {
  const { a } = await built();
  const id = await user(a, 'direct@example.com');
  await addAccount(a, id, 'k3');
  const [row] = await a.query(`SELECT actor, user_id FROM wealth_audit_log WHERE table_name = 'wealth_accounts'`);
  assert.deepEqual([row.actor, row.user_id], ['external', null]);
});

test('0064: usage is kept per user, old rows keep the no-user id, and the same name for two users is two rows', async () => {
  const { a } = await built();
  const me = await user(a, 'me@example.com');
  const other = await user(a, 'other@example.com');
  await a.query(`INSERT INTO wealth_api_usage(day, kind, name, calls) VALUES ('2026-11-27', 'bss', 'GET /x', 5)`);
  const [old] = await a.query(`SELECT user_id FROM wealth_api_usage`);
  assert.equal(old.user_id, NONE);
  const add = (id, calls) => a.query(`INSERT INTO wealth_api_usage(day, kind, name, user_id, calls) VALUES ('2026-11-27', 'bss', 'GET /x', $1, $2)
    ON CONFLICT (day, kind, name, user_id) DO UPDATE SET calls = wealth_api_usage.calls + EXCLUDED.calls`, [id, calls]);
  await add(me, 2); await add(me, 3); await add(other, 4);
  const rows = await a.query(`SELECT user_id, calls::int AS calls FROM wealth_api_usage ORDER BY calls`);
  assert.deepEqual(rows.map(r => r.calls), [4, 5, 5]);
  const [mine] = await a.query(`SELECT calls::int AS calls FROM wealth_api_usage WHERE user_id = $1`, [me]);
  assert.equal(mine.calls, 5, 'the second add for the same user was added to the first');
});

test('0064: the migration can be run again without error', async () => {
  const { a } = await built();
  for (const m of loadMigrations(MIGRATIONS_DIR).filter(x => /^006[34]/.test(x.id ?? x.name ?? ''))) await a.exec(m.sql);
  const [{ n }] = await a.query(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = 'wealth_api_usage' AND column_name = 'user_id'`);
  assert.equal(n, 1);
});
