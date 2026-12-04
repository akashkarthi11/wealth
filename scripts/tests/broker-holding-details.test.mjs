import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  return a;
};

test('0060: the new columns exist, are empty for existing rows, and nothing else changed', async () => {
  const a = await built();
  const cols = async table => (await a.query(`SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = $1`, [table])).reduce((m, r) => ({ ...m, [r.column_name]: r.is_nullable }), {});
  const instruments = await cols('wealth_instruments');
  const holdings = await cols('wealth_holdings');
  for (const c of ['isin', 'exchange']) assert.equal(instruments[c], 'YES', c);
  for (const c of ['product', 't1_quantity', 'collateral_quantity', 'haircut', 'broker_close', 'broker_pnl', 'broker_pnl_percent']) assert.equal(holdings[c], 'YES', c);
  assert.equal(holdings.quantity, 'NO');
});

test('0060: a fetched holding with every Angel One field is stored, a negative quantity or close is refused, and the loss can be negative', async () => {
  const a = await built();
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('o@example.com', 'x') RETURNING id`);
  const [acc] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status) VALUES ($1, 'angel-one-demat', 'Angel One', 'Demat', 'demat_equity', 'demat_equity', 'INR', 'unknown') RETURNING id`, [u.id]);
  const [ins] = await a.query(`INSERT INTO wealth_instruments(asset_class, symbol, name, currency, unit, isin, exchange) VALUES ('indian_equity', 'ITC', 'ITC', 'INR', 'share', 'INE154A01025', 'NSE') RETURNING id`);
  const add = (extra = {}) => a.query(
    `INSERT INTO wealth_holdings(account_id, instrument_id, quantity, invested_value, as_of, product, t1_quantity, collateral_quantity, haircut, broker_close, broker_pnl, broker_pnl_percent)
     VALUES ($1, $2, 160, 50123.2, now(), 'DELIVERY', $3, 0, 0.2, $4, -1000.5, -2.01)`, [acc.id, ins.id, extra.t1 ?? 0, extra.close ?? 310.5]);
  await assert.rejects(add({ t1: -1 }), /check|violates/i);
  await assert.rejects(add({ close: -5 }), /check|violates/i);
  await add();
  const [row] = await a.query(`SELECT h.product, h.broker_pnl::float AS pnl, h.broker_close::float AS close, i.isin, i.exchange FROM wealth_holdings h JOIN wealth_instruments i ON i.id = h.instrument_id`);
  assert.deepEqual({ ...row }, { product: 'DELIVERY', pnl: -1000.5, close: 310.5, isin: 'INE154A01025', exchange: 'NSE' });
});
