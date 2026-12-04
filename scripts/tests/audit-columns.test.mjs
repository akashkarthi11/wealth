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
const newUser = async (a, email) => (await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ($1, 'x') RETURNING id, user_no`, [email]))[0];
const acct = (a, uid, key) => a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code) VALUES ($1,$2,'Bank','Main','savings','savings') RETURNING id`, [uid, key]);

test('0054: every Wealth table has the audit columns and trigger, and no time column is stored twice', async () => {
  const a = await built();
  const missing = await a.query(`SELECT t.table_name FROM information_schema.tables t WHERE t.table_schema='public' AND t.table_type='BASE TABLE' AND t.table_name LIKE 'wealth\\_%'
    AND t.table_name NOT IN ('wealth_schema_migrations','wealth_audit_log','wealth_data_version','wealth_role_menus')
    AND (NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_name=t.table_name AND c.column_name='crtd_by')
      OR NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_name=t.table_name AND c.column_name='updt_by')
      OR NOT EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid=('public.'||quote_ident(t.table_name))::regclass AND g.tgname='wealth_audit_cols'))`);
  assert.deepEqual(missing, []);
  const dup = await a.query(`SELECT c1.table_name FROM information_schema.columns c1 JOIN information_schema.columns c2 ON c2.table_name=c1.table_name
    WHERE (c1.column_name='created_at' AND c2.column_name='crtd_dt') OR (c1.column_name='updated_at' AND c2.column_name='updt_dt')`);
  assert.deepEqual(dup, []);
});

test('0054: a signed-in writer is recorded by user number; created_* never change on update', async () => {
  const a = await built();
  const u = await newUser(a, 'owner@example.com');
  assert.ok(u.user_no >= 2, 'user numbers start at 2, 1 is the system');
  await a.exec(`SELECT set_config('wealth.actor','owner',false), set_config('wealth.user_id','${u.id}',false)`);
  const [{ id }] = await acct(a, u.id, 'k1');
  let [r] = await a.query(`SELECT crtd_by, updt_by, created_at, updated_at FROM wealth_accounts WHERE id=$1`, [id]);
  assert.equal(r.crtd_by, u.user_no);
  assert.equal(r.updt_by, u.user_no);
  const other = await newUser(a, 'admin@example.com');
  await a.exec(`SELECT set_config('wealth.user_id','${other.id}',false)`);
  await a.query(`UPDATE wealth_accounts SET account_name='Renamed' WHERE id=$1`, [id]);
  [r] = await a.query(`SELECT crtd_by, updt_by FROM wealth_accounts WHERE id=$1`, [id]);
  assert.equal(r.crtd_by, u.user_no, 'created_by stays');
  assert.equal(r.updt_by, other.user_no, 'updated_by follows the writer');
});

test('0054: cron and job writes are the system user 1', async () => {
  const a = await built();
  const u = await newUser(a, 'owner@example.com');
  await a.exec(`SELECT set_config('wealth.actor','cron',false), set_config('wealth.user_id','',false)`);
  const [{ id }] = await acct(a, u.id, 'k2');
  const [r] = await a.query(`SELECT crtd_by, updt_by FROM wealth_accounts WHERE id=$1`, [id]);
  assert.equal(r.crtd_by, 1);
  assert.equal(r.updt_by, 1);
});

test('0054: an update that changes nothing leaves updated_at and updated_by alone', async () => {
  const a = await built();
  const u = await newUser(a, 'owner@example.com');
  await a.exec(`SELECT set_config('wealth.actor','owner',false), set_config('wealth.user_id','${u.id}',false)`);
  const [{ id }] = await acct(a, u.id, 'k3');
  const [before] = await a.query(`SELECT updated_at, updt_by FROM wealth_accounts WHERE id=$1`, [id]);
  await a.query(`UPDATE wealth_accounts SET account_name='Main' WHERE id=$1`, [id]);
  const [after] = await a.query(`SELECT updated_at, updt_by FROM wealth_accounts WHERE id=$1`, [id]);
  assert.equal(String(after.updated_at), String(before.updated_at));
  assert.equal(after.updt_by, before.updt_by);
});

test('wealth_add_audit adds the columns to a new table, with crtd_dt and updt_dt because it has no created_at', async () => {
  const a = await built();
  await a.exec(`CREATE TABLE wealth_probe (id serial PRIMARY KEY, name text); SELECT wealth_add_audit('wealth_probe');`);
  const cols = (await a.query(`SELECT column_name FROM information_schema.columns WHERE table_name='wealth_probe'`)).map(r => r.column_name);
  for (const c of ['crtd_dt', 'crtd_by', 'updt_dt', 'updt_by']) assert.ok(cols.includes(c), c);
  await a.exec(`SELECT set_config('wealth.actor','cron',false)`);
  await a.query(`INSERT INTO wealth_probe(name) VALUES ('x')`);
  const [r] = await a.query(`SELECT crtd_dt, crtd_by FROM wealth_probe`);
  assert.ok(r.crtd_dt);
  assert.equal(r.crtd_by, 1);
});
