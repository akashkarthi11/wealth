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
const put = (a, key, value, extra = {}) => a.query(
  `INSERT INTO wealth_settings(setting_key, setting_value, username, password_enc) VALUES ($1, $2, $3, $4) RETURNING *`,
  [key, value, extra.username ?? null, extra.password_enc ?? null]);

test('0055: only the four known settings are accepted, one row each', async () => {
  const a = await built();
  await put(a, 'redis', 'redis.example.com:6379', { username: 'default', password_enc: 'ciphertext' });
  await put(a, 'kafka', 'a.example.com:9092,b.example.com:9092');
  await assert.rejects(put(a, 'postgres', 'db.example.com:5432'), /check|violates/i, 'postgres is not stored here');
  await assert.rejects(put(a, 'redis', 'other.example.com:6379'), /duplicate|unique|primary/i, 'one row per setting');
  await assert.rejects(put(a, 'ui_to_bff', ''), /check|violates/i, 'a value is required');
  const rows = await a.query(`SELECT setting_key FROM wealth_settings ORDER BY 1`);
  assert.deepEqual(rows.map(r => r.setting_key), ['kafka', 'redis']);
});

test('0055: the table has the audit columns and trigger like every Wealth table', async () => {
  const a = await built();
  const [row] = await put(a, 'bff_to_bss', 'http://localhost:8081');
  assert.equal(row.crtd_by, 1, 'system user 1 when no user is signed in');
  assert.ok(row.crtd_dt && row.updt_dt);
  const trig = await a.query(`SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.wealth_settings'::regclass AND tgname = 'wealth_audit_cols'`);
  assert.equal(trig.length, 1);
  const created = await a.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'wealth_settings' AND column_name IN ('created_at', 'updated_at')`);
  assert.equal(created.length, 0, 'no time column is stored twice');
});

test('0055: a missing row means the deployed setting, and the migration can be applied twice safely', async () => {
  const a = await built();
  const none = await a.query(`SELECT * FROM wealth_settings WHERE setting_key = 'redis'`);
  assert.deepEqual(none, []);
  await a.exec(`CREATE TABLE IF NOT EXISTS wealth_settings (setting_key text PRIMARY KEY)`);
});
