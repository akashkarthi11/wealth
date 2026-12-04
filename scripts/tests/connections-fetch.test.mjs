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

test('0059: the fetch columns exist, nothing is switched on by default and the seed rows are unchanged', async () => {
  const a = await built();
  const rows = await a.query(`SELECT provider, auto_fetch, credential_extra_enc, owner_user_id, last_fetch_at, last_fetch_note, enabled FROM wealth_connections WHERE provider NOT LIKE 'gmail%' AND provider <> 'indstocks' ORDER BY provider`);
  assert.deepEqual(rows.map(r => r.provider), ['angel-one', 'anthropic', 'gemini', 'yahoo']);
  for (const r of rows) {
    assert.equal(r.auto_fetch, false);
    assert.equal(r.credential_extra_enc, null);
    assert.equal(r.owner_user_id, null);
    assert.equal(r.last_fetch_at, null);
    assert.equal(r.last_fetch_note, null);
    assert.equal(r.enabled, false);
  }
});

test('0059: the owner is a real user (and is cleared if that user is deleted), and the fetch note is short', async () => {
  const a = await built();
  await assert.rejects(a.query(`UPDATE wealth_connections SET owner_user_id = gen_random_uuid() WHERE provider = 'angel-one'`), /foreign|violates/i);
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('owner@example.com', 'x') RETURNING id`);
  await a.query(`UPDATE wealth_connections SET owner_user_id = $1, last_fetch_at = now(), last_fetch_note = '12 holdings' WHERE provider = 'angel-one'`, [u.id]);
  await assert.rejects(a.query(`UPDATE wealth_connections SET last_fetch_note = $1 WHERE provider = 'angel-one'`, ['x'.repeat(201)]), /check|violates/i);
  await a.query(`DELETE FROM wealth_users WHERE id = $1`, [u.id]);
  const [row] = await a.query(`SELECT owner_user_id FROM wealth_connections WHERE provider = 'angel-one'`);
  assert.equal(row.owner_user_id, null);
});

test('0059: an Angel One holding fits the existing investment tables the fetch writes to', async () => {
  const a = await built();
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('owner@example.com', 'x') RETURNING id`);
  const [acc] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status)
    VALUES ($1, 'angel-one-demat', 'Angel One', 'Demat account', 'demat_equity', 'demat_equity', 'INR', 'unknown') RETURNING id`, [u.id]);
  const [ins] = await a.query(`INSERT INTO wealth_instruments(asset_class, symbol, name, currency, unit, price_source, price_source_symbol)
    VALUES ('indian_equity', 'RELIANCE', 'RELIANCE', 'INR', 'share', 'angel_one', 'RELIANCE-EQ') RETURNING id`);
  await a.query(`INSERT INTO wealth_holdings(account_id, instrument_id, quantity, invested_value, as_of, status) VALUES ($1, $2, 10, 24500.5, now(), 'active')`, [acc.id, ins.id]);
  await a.query(`INSERT INTO wealth_instrument_prices(instrument_id, as_of, source, price) VALUES ($1, now(), 'angel_one', 2512.35)`, [ins.id]);
  await a.query(`UPDATE wealth_holdings SET quantity = 0, status = 'closed', closed_at = now() WHERE account_id = $1`, [acc.id]);
  const [h] = await a.query(`SELECT status, quantity FROM wealth_holdings WHERE account_id = $1`, [acc.id]);
  assert.deepEqual([h.status, Number(h.quantity)], ['closed', 0]);
});
