import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

// The investment queries are read from the BSS source, so what is tested is what runs.
const SOURCE = new URL('../../../wealth-bss-dev/src/main/java/com/wealth/bss/query/QueryConstants.java', import.meta.url);
const sql = name => {
  const text = fs.readFileSync(SOURCE, 'utf8');
  const start = text.indexOf(`String ${name} =`);
  assert.ok(start > 0, `${name} not found`);
  const body = text.slice(start, text.indexOf(';\n', start));
  const joined = [...body.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => m[1]).join('');
  let n = 0;
  return joined.replace(/\?/g, () => `$${++n}`).replace(/CAST\(\$(\d+) AS UUID\)/g, '$$$1::uuid').replace(/CAST\(STRING_TO_ARRAY\(\$(\d+), ','\) AS UUID\[\]\)/g, "string_to_array($$$1, ',')::uuid[]");
};

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('owner@example.com', 'x') RETURNING id`);
  const [acc] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status) VALUES ($1, 'angel-one-demat', 'Angel One', 'Demat', 'demat_equity', 'demat_equity', 'INR', 'unknown') RETURNING id`, [u.id]);
  return { a, accountId: acc.id };
};

const instrument = (a, symbol, isin = `INE${symbol}`, exchange = 'NSE') => a.query(sql('UPSERT_INSTRUMENT'), ['indian_equity', symbol, symbol, 'INR', 'share', 'yahoo', `${symbol}.NS`, isin, exchange]);
const hold = (a, acc, id, q, inv, at, extra = ['DELIVERY', 2, 0, 0.2, 2400, -5, -0.2]) => a.query(sql('UPSERT_HOLDING'), [acc, id, q, inv, at, ...extra]);

test('a new share is added once and an existing one is left as it is', async () => {
  const { a } = await built();
  await a.query(`INSERT INTO wealth_instruments(asset_class, symbol, name, currency, unit, price_source, price_source_symbol) VALUES ('indian_equity', 'LT', 'Larsen & Toubro', 'INR', 'share', 'twelve', 'LT-X')`);
  const [first] = await instrument(a, 'RELIANCE');
  const [again] = await instrument(a, 'RELIANCE');
  assert.equal(first.id, again.id);
  const [lt] = await instrument(a, 'LT');
  const [row] = await a.query(`SELECT name, price_source, price_source_symbol FROM wealth_instruments WHERE id = $1`, [lt.id]);
  assert.deepEqual({ ...row }, { name: 'Larsen & Toubro', price_source: 'twelve', price_source_symbol: 'LT-X' });
  const [{ count }] = await a.query(`SELECT count(*)::int AS count FROM wealth_instruments WHERE symbol IN ('LT', 'RELIANCE')`);
  assert.equal(count, 2);
  // the empty ISIN and exchange of the older instrument were filled in; a later fetch with other values does not overwrite them
  const [filled] = await a.query(`SELECT isin, exchange FROM wealth_instruments WHERE id = $1`, [lt.id]);
  assert.deepEqual({ ...filled }, { isin: 'INELT', exchange: 'NSE' });
  await instrument(a, 'LT', 'INEOTHER', 'BSE');
  const [kept] = await a.query(`SELECT isin, exchange FROM wealth_instruments WHERE id = $1`, [lt.id]);
  assert.deepEqual({ ...kept }, { isin: 'INELT', exchange: 'NSE' });
});

test('a holding is created, updated in place and reopened when the share comes back', async () => {
  const { a, accountId } = await built();
  const [{ id }] = await instrument(a, 'TCS');
  await hold(a, accountId, id, 3, 10500, '2026-11-26T13:00:00Z');
  await hold(a, accountId, id, 5, 17500, '2026-11-27T13:00:00Z');
  let rows = await a.query(`SELECT quantity::float AS q, invested_value::float AS v, status FROM wealth_holdings WHERE account_id = $1`, [accountId]);
  assert.deepEqual(rows.map(r => ({ ...r })), [{ q: 5, v: 17500, status: 'active' }]);
  const [extra] = await a.query(`SELECT product, t1_quantity::float AS t1, haircut::float AS haircut, broker_close::float AS close, broker_pnl::float AS pnl, broker_pnl_percent::float AS pct FROM wealth_holdings WHERE account_id = $1`, [accountId]);
  assert.deepEqual({ ...extra }, { product: 'DELIVERY', t1: 2, haircut: 0.2, close: 2400, pnl: -5, pct: -0.2 });

  await a.query(sql('CLOSE_MISSING_HOLDINGS'), [accountId, '']);
  rows = await a.query(`SELECT quantity::float AS q, status, closed_at FROM wealth_holdings WHERE account_id = $1`, [accountId]);
  assert.equal(rows[0].status, 'closed');
  assert.equal(rows[0].q, 0);
  assert.ok(rows[0].closed_at);

  await hold(a, accountId, id, 2, 7000, '2026-11-28T13:00:00Z');
  rows = await a.query(`SELECT quantity::float AS q, status, closed_at FROM wealth_holdings WHERE account_id = $1`, [accountId]);
  assert.deepEqual(rows.map(r => ({ ...r })), [{ q: 2, status: 'active', closed_at: null }]);
});

test('closing keeps the shares still held, closes the others and leaves other accounts alone', async () => {
  const { a, accountId } = await built();
  const [u2] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('other@example.com', 'x') RETURNING id`);
  const [other] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code, currency, balance_status) VALUES ($1, 'zerodha', 'Zerodha', 'Demat', 'demat_equity', 'demat_equity', 'INR', 'unknown') RETURNING id`, [u2.id]);
  const [{ id: kept }] = await instrument(a, 'INFY');
  const [{ id: gone }] = await instrument(a, 'WIPRO');
  for (const id of [kept, gone]) await hold(a, accountId, id, 4, 400, '2026-11-26T13:00:00Z');
  await hold(a, other.id, gone, 9, 900, '2026-11-26T13:00:00Z');

  const [{ count }] = await a.query(`WITH c AS (${sql('CLOSE_MISSING_HOLDINGS')} RETURNING 1) SELECT count(*)::int AS count FROM c`, [accountId, kept]);
  assert.equal(count, 1);
  const rows = await a.query(`SELECT account_id, instrument_id, status FROM wealth_holdings ORDER BY status, quantity`);
  const status = (acc, ins) => rows.find(r => r.account_id === acc && r.instrument_id === ins).status;
  assert.equal(status(accountId, kept), 'active');
  assert.equal(status(accountId, gone), 'closed');
  assert.equal(status(other.id, gone), 'active');
});

test('a price is added once per instrument, time and source', async () => {
  const { a } = await built();
  const [{ id }] = await instrument(a, 'HDFCBANK');
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [id, '2026-11-26T13:00:00Z', 'angel-one', 1700.5]);
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [id, '2026-11-26T13:00:00Z', 'angel-one', 1800]);
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [id, '2026-11-26T13:00:00Z', 'yahoo', 1701]);
  const rows = await a.query(`SELECT source, price::float AS price FROM wealth_instrument_prices WHERE instrument_id = $1 ORDER BY source`, [id]);
  assert.deepEqual(rows.map(r => ({ ...r })), [{ source: 'angel-one', price: 1700.5 }, { source: 'yahoo', price: 1701 }]);
});

test('the account value is quantity x latest price for active holdings only, per user, ignoring rejected and unpriced shares', async () => {
  const { a, accountId } = await built();
  const [{ id: user }] = await a.query(`SELECT user_id AS id FROM wealth_accounts WHERE id = $1`, [accountId]);
  const [{ id: one }] = await instrument(a, 'AAA');
  const [{ id: two }] = await instrument(a, 'BBB');
  const [{ id: three }] = await instrument(a, 'CCC');
  const [{ id: four }] = await instrument(a, 'DDD');
  for (const [id, q] of [[one, 10], [two, 2], [three, 5], [four, 1]]) await hold(a, accountId, id, q, 1, '2026-11-26T13:00:00Z');
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [one, '2026-11-25T13:00:00Z', 'angel-one', 100]);
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [one, '2026-11-26T13:00:00Z', 'angel-one', 110]);
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [two, '2026-11-26T13:00:00Z', 'angel-one', 50]);
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [four, '2026-11-26T13:00:00Z', 'angel-one', 9]);
  await a.query(`UPDATE wealth_instrument_prices SET rejected_at = now() WHERE instrument_id = $1`, [four]);
  await a.query(sql('CLOSE_MISSING_HOLDINGS'), [accountId, [one, two, four].join(',')]);

  const rows = await a.query(sql('FIND_HOLDING_VALUES_BY_USER'), [user]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].account_id, accountId);
  assert.equal(Number(rows[0].balance), 10 * 110 + 2 * 50);
  assert.equal(new Date(rows[0].as_of).toISOString(), '2026-11-26T13:00:00.000Z');

  const [{ id: other }] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('x@example.com', 'x') RETURNING id`);
  assert.equal((await a.query(sql('FIND_HOLDING_VALUES_BY_USER'), [other])).length, 0);
});

test('the holdings list has account, instrument and latest price per active holding, largest value first, and an unpriced share stays in with null price', async () => {
  const { a, accountId } = await built();
  const [{ id: user }] = await a.query(`SELECT user_id AS id FROM wealth_accounts WHERE id = $1`, [accountId]);
  const [{ id: small }] = await instrument(a, 'SMALL');
  const [{ id: big }] = await instrument(a, 'BIG');
  const [{ id: none }] = await instrument(a, 'NONE');
  const [{ id: sold }] = await instrument(a, 'SOLD');
  for (const [id, q] of [[small, 1], [big, 10], [none, 3], [sold, 4]]) await hold(a, accountId, id, q, q * 10, '2026-11-26T13:00:00Z');
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [small, '2026-11-26T13:00:00Z', 'angel-one', 5]);
  await a.query(sql('INSERT_INSTRUMENT_PRICE'), [big, '2026-11-26T13:00:00Z', 'angel-one', 20]);
  await a.query(sql('CLOSE_MISSING_HOLDINGS'), [accountId, [small, big, none].join(',')]);

  const rows = await a.query(sql('FIND_HOLDING_DETAILS_BY_USER'), [user]);
  assert.deepEqual(rows.map(r => r.symbol), ['BIG', 'SMALL', 'NONE']);
  assert.equal(rows[0].bank_name, 'Angel One');
  assert.equal(rows[0].account_currency, 'INR');
  assert.equal(rows[0].currency, 'INR');
  assert.equal(Number(rows[0].quantity), 10);
  assert.equal(Number(rows[0].invested_value), 100);
  assert.equal(Number(rows[0].price), 20);
  assert.equal(rows[0].price_source, 'angel-one');
  assert.equal(rows[0].price_source_symbol, 'BIG.NS');
  assert.equal(rows[0].isin, 'INEBIG');
  assert.equal(rows[0].exchange, 'NSE');
  assert.equal(rows[0].product, 'DELIVERY');
  assert.equal(Number(rows[0].broker_close), 2400);
  assert.equal(Number(rows[0].broker_pnl), -5);
  assert.equal(rows[2].price, null);

  const [{ id: other }] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('y@example.com', 'x') RETURNING id`);
  assert.equal((await a.query(sql('FIND_HOLDING_DETAILS_BY_USER'), [other])).length, 0);
});
