// 0076: a user's profile details are four optional columns on wealth_users, checked by the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

test('the profile columns are optional, hold valid values and refuse invalid ones', async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('p@example.com', 'x') RETURNING id`);
  const [fresh] = await a.query(`SELECT display_name, mobile, pref_date_format, pref_home FROM wealth_users WHERE id = $1`, [u.id]);
  assert.deepEqual([fresh.display_name, fresh.mobile, fresh.pref_date_format, fresh.pref_home], [null, null, null, null], 'nothing is set by default');

  await a.query(`UPDATE wealth_users SET display_name = 'Karthi', mobile = '+91 98765 43210', pref_date_format = 'iso', pref_home = 'banks' WHERE id = $1`, [u.id]);
  const [set] = await a.query(`SELECT display_name, mobile, pref_date_format, pref_home FROM wealth_users WHERE id = $1`, [u.id]);
  assert.deepEqual([set.display_name, set.mobile, set.pref_date_format, set.pref_home], ['Karthi', '+91 98765 43210', 'iso', 'banks']);

  await assert.rejects(a.query(`UPDATE wealth_users SET display_name = '' WHERE id = $1`, [u.id]), /check|violates/i);
  await assert.rejects(a.query(`UPDATE wealth_users SET display_name = $2 WHERE id = $1`, [u.id, 'x'.repeat(61)]), /check|violates/i);
  await assert.rejects(a.query(`UPDATE wealth_users SET mobile = 'call me' WHERE id = $1`, [u.id]), /check|violates/i);
  await assert.rejects(a.query(`UPDATE wealth_users SET pref_date_format = 'long' WHERE id = $1`, [u.id]), /check|violates/i);
  await assert.rejects(a.query(`UPDATE wealth_users SET pref_home = 'Not A Key' WHERE id = $1`, [u.id]), /check|violates/i);
});
