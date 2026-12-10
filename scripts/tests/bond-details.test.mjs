// Migration 0119: bond terms, the purchase day of a holding and the payout calendar, exercised with the statements the BSS runs
// (BondQueryConstants in wealth-bss, with ? written as $n). In-memory PostgreSQL only.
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
const BOND_SQL = MIGRATIONS.find(m => m.id === '0119_bond_details').sql;

const UPSERT_TERMS = `INSERT INTO WEALTH_BOND_TERMS (INSTRUMENT_ID, ISSUER, FACE_VALUE, COUPON_RATE, COUPON_TYPE, PAYOUT_FREQUENCY, DAY_COUNT, ISSUE_DATE, MATURITY_DATE,
  REPAYMENT, SECURED, SENIORITY, RATING, RATING_AGENCY, SOURCE_URLS, CONFIRMED_AT) VALUES (CAST($1 AS UUID), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())
  ON CONFLICT (INSTRUMENT_ID) DO UPDATE SET ISSUER = EXCLUDED.ISSUER, FACE_VALUE = EXCLUDED.FACE_VALUE, COUPON_RATE = EXCLUDED.COUPON_RATE, COUPON_TYPE = EXCLUDED.COUPON_TYPE,
  PAYOUT_FREQUENCY = EXCLUDED.PAYOUT_FREQUENCY, DAY_COUNT = EXCLUDED.DAY_COUNT, ISSUE_DATE = EXCLUDED.ISSUE_DATE, MATURITY_DATE = EXCLUDED.MATURITY_DATE,
  REPAYMENT = EXCLUDED.REPAYMENT, SECURED = EXCLUDED.SECURED, SENIORITY = EXCLUDED.SENIORITY, RATING = EXCLUDED.RATING, RATING_AGENCY = EXCLUDED.RATING_AGENCY,
  SOURCE_URLS = EXCLUDED.SOURCE_URLS, CONFIRMED_AT = EXCLUDED.CONFIRMED_AT`;
const UPDATE_ISIN = `UPDATE WEALTH_INSTRUMENTS SET ISIN = $1 WHERE ID = CAST($2 AS UUID) AND ASSET_CLASS = 'bond' AND ISIN IS DISTINCT FROM $3`;
const UPDATE_BOUGHT_ON = `UPDATE WEALTH_HOLDINGS SET BOUGHT_ON = $1 WHERE ACCOUNT_ID = CAST($2 AS UUID) AND INSTRUMENT_ID = CAST($3 AS UUID)`;
const DELETE_EXPECTED = `DELETE FROM WEALTH_BOND_PAYOUTS WHERE ACCOUNT_ID = CAST($1 AS UUID) AND INSTRUMENT_ID = CAST($2 AS UUID) AND STATUS = 'expected'`;
const INSERT_PAYOUT = `INSERT INTO WEALTH_BOND_PAYOUTS (ACCOUNT_ID, INSTRUMENT_ID, DUE_ON, KIND, EXPECTED_AMOUNT) VALUES (CAST($1 AS UUID), CAST($2 AS UUID), $3, $4, $5)
  ON CONFLICT (ACCOUNT_ID, INSTRUMENT_ID, DUE_ON, KIND) DO NOTHING`;
const FIND_BONDS = `SELECT H.ACCOUNT_ID, I.ID AS INSTRUMENT_ID, I.NAME, I.SYMBOL, I.ISIN, H.QUANTITY, H.BOUGHT_ON, T.ISSUER, T.FACE_VALUE, T.COUPON_RATE,
  T.COUPON_TYPE, T.PAYOUT_FREQUENCY, T.DAY_COUNT, T.ISSUE_DATE, T.MATURITY_DATE, T.REPAYMENT, T.SECURED, T.SENIORITY, T.RATING, T.RATING_AGENCY, T.SOURCE_URLS, T.CONFIRMED_AT
  FROM WEALTH_HOLDINGS H JOIN WEALTH_ACCOUNTS A ON A.ID = H.ACCOUNT_ID JOIN WEALTH_INSTRUMENTS I ON I.ID = H.INSTRUMENT_ID
  LEFT JOIN WEALTH_BOND_TERMS T ON T.INSTRUMENT_ID = I.ID WHERE A.USER_ID = CAST($1 AS UUID) AND H.STATUS = 'active' AND I.ASSET_CLASS = 'bond'
  ORDER BY T.MATURITY_DATE NULLS LAST, I.NAME`;
const FIND_PAYOUTS = `SELECT P.ID, P.ACCOUNT_ID, P.INSTRUMENT_ID, P.DUE_ON, P.KIND, P.EXPECTED_AMOUNT, P.STATUS, P.RECEIVED_AMOUNT, P.TDS_AMOUNT,
  P.RECEIVED_ON, P.TRANSACTION_ID FROM WEALTH_BOND_PAYOUTS P JOIN WEALTH_ACCOUNTS A ON A.ID = P.ACCOUNT_ID WHERE A.USER_ID = CAST($1 AS UUID) ORDER BY P.DUE_ON, P.KIND`;

const day = value => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));

// A user with a Bonds account holding one bond by hand, and a second bond holding without terms.
async function bondHolding() {
  const { a } = await freshDb();
  await applyMigrations(a, MIGRATIONS, { log: () => {} });
  const [user] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('owner@example.com', 'x') RETURNING id`);
  await a.exec(`SELECT set_config('wealth.actor','owner',false), set_config('wealth.user_id','${user.id}',false)`);
  const [account] = await a.query(`INSERT INTO wealth_accounts(user_id, account_key, bank_name, account_name, account_type, subtype_code)
    VALUES ($1, 'indmoney-bond-bonds', 'INDmoney', 'Bonds', 'bond', 'bond') RETURNING id`, [user.id]);
  const instrument = async (symbol, name) => (await a.query(`INSERT INTO wealth_instruments(asset_class, symbol, name, currency, unit, price_source)
    VALUES ('bond', $1, $2, 'INR', 'unit', 'manual') RETURNING id`, [symbol, name]))[0].id;
  const bond = await instrument('BN-AGRITECH-LTD', 'B.N. Agritech Limited');
  const bare = await instrument('SOME-OTHER-BOND', 'Some other bond');
  for (const id of [bond, bare]) {
    await a.query(`INSERT INTO wealth_holdings(account_id, instrument_id, quantity, invested_value, as_of) VALUES ($1, $2, 1, 9700.01, now())`, [account.id, id]);
  }
  return { a, user: user.id, account: account.id, bond, bare };
}

const terms = (instrument, over = {}) => {
  const t = { issuer: 'B.N. Agritech Limited', face: 10000, rate: 0.0975, type: 'fixed', frequency: 'quarterly', dayCount: 'actual_actual', issue: null, maturity: '2028-11-27',
    repayment: 'at_maturity', secured: true, seniority: 'senior', rating: 'A', agency: 'Acuite', urls: 'https://one.example/bond\nhttps://two.example/bond', ...over };
  return [instrument, t.issuer, t.face, t.rate, t.type, t.frequency, t.dayCount, t.issue, t.maturity, t.repayment, t.secured, t.seniority, t.rating, t.agency, t.urls];
};

test('0119: a bond save stores the ISIN, the purchase day, the terms and the calendar, and the list reads them back', async () => {
  const { a, user, account, bond, bare } = await bondHolding();
  await a.query(UPDATE_ISIN, ['INE00XL07015', bond, 'INE00XL07015']);
  await a.query(UPDATE_BOUGHT_ON, ['2026-12-01', account, bond]);
  await a.query(UPSERT_TERMS, terms(bond));
  await a.query(DELETE_EXPECTED, [account, bond]);
  for (const [due, kind, amount] of [['2027-02-27', 'interest', 245.75], ['2028-11-27', 'interest', 245.75], ['2028-11-27', 'principal', 10000]]) {
    await a.query(INSERT_PAYOUT, [account, bond, due, kind, amount]);
  }

  const bonds = await a.query(FIND_BONDS, [user]);
  assert.equal(bonds.length, 2);
  assert.equal(bonds[0].instrument_id, bond, 'the bond with a maturity date comes first');
  assert.equal(bonds[0].isin, 'INE00XL07015');
  assert.equal(day(bonds[0].bought_on), '2026-12-01');
  assert.equal(Number(bonds[0].coupon_rate), 0.0975);
  assert.equal(Number(bonds[0].face_value), 10000);
  assert.equal(bonds[0].payout_frequency, 'quarterly');
  assert.equal(day(bonds[0].maturity_date), '2028-11-27');
  assert.equal(bonds[0].secured, true);
  assert.ok(bonds[0].confirmed_at, 'the save stamps when the owner confirmed the terms');
  assert.equal(bonds[1].instrument_id, bare);
  assert.equal(bonds[1].maturity_date, null, 'a bond without terms is still listed');

  const payouts = await a.query(FIND_PAYOUTS, [user]);
  assert.deepEqual(payouts.map(p => `${day(p.due_on)} ${p.kind} ${Number(p.expected_amount)} ${p.status}`),
    ['2027-02-27 interest 245.75 expected', '2028-11-27 interest 245.75 expected', '2028-11-27 principal 10000 expected']);

  const [other] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('other@example.com', 'x') RETURNING id`);
  assert.deepEqual(await a.query(FIND_BONDS, [other.id]), [], 'another user sees none of it');
  assert.deepEqual(await a.query(FIND_PAYOUTS, [other.id]), []);
});

test('0119: saving again replaces the terms and the payouts still expected, and keeps a payout already received', async () => {
  const { a, user, account, bond } = await bondHolding();
  await a.query(UPSERT_TERMS, terms(bond));
  await a.query(INSERT_PAYOUT, [account, bond, '2027-02-27', 'interest', 245.75]);
  await a.query(INSERT_PAYOUT, [account, bond, '2027-05-27', 'interest', 237.74]);
  await a.query(`UPDATE wealth_bond_payouts SET status = 'received', received_amount = 221.18, tds_amount = 24.57, received_on = '2027-02-27' WHERE due_on = '2027-02-27'`);

  await a.query(UPSERT_TERMS, terms(bond, { rate: 0.1, frequency: 'half_yearly', secured: null, seniority: null, rating: null, agency: null, urls: null }));
  await a.query(DELETE_EXPECTED, [account, bond]);
  await a.query(INSERT_PAYOUT, [account, bond, '2027-02-27', 'interest', 500]);
  await a.query(INSERT_PAYOUT, [account, bond, '2027-11-27', 'interest', 500]);

  const [saved] = await a.query(FIND_BONDS, [user]);
  assert.equal(Number(saved.coupon_rate), 0.1);
  assert.equal(saved.payout_frequency, 'half_yearly');
  assert.equal(saved.secured, null);
  assert.equal(saved.rating, null);
  const payouts = await a.query(FIND_PAYOUTS, [user]);
  assert.deepEqual(payouts.map(p => `${day(p.due_on)} ${Number(p.expected_amount)} ${p.status}`), ['2027-02-27 245.75 received', '2027-11-27 500 expected']);
  assert.equal(Number(payouts[0].tds_amount), 24.57);
});

test('0119: the ISIN is written on a bond only, and only when it differs', async () => {
  const { a, bond } = await bondHolding();
  const [share] = await a.query(`INSERT INTO wealth_instruments(asset_class, symbol, name, currency, unit) VALUES ('indian_equity', 'LT', 'Larsen', 'INR', 'share') RETURNING id`);
  await a.query(UPDATE_ISIN, ['INE00XL07015', share.id, 'INE00XL07015']);
  await a.query(UPDATE_ISIN, ['INE00XL07015', bond, 'INE00XL07015']);
  const before = await a.query(`SELECT isin, updt_dt FROM wealth_instruments WHERE id = $1`, [bond]);
  await a.query(UPDATE_ISIN, ['INE00XL07015', bond, 'INE00XL07015']);
  const after = await a.query(`SELECT isin, updt_dt FROM wealth_instruments WHERE id = $1`, [bond]);
  assert.equal(before[0].isin, 'INE00XL07015');
  assert.deepEqual(after, before, 'the same ISIN again changes nothing');
  assert.equal((await a.query(`SELECT isin FROM wealth_instruments WHERE id = $1`, [share.id]))[0].isin, null, 'a share is left alone');
});

test('0119: the tables refuse values outside the allowed ones and follow their holding', async () => {
  const { a, account, bond, bare } = await bondHolding();
  await assert.rejects(a.query(UPSERT_TERMS, terms(bond, { rate: 9.75 })), /coupon_rate/, 'the rate is a fraction, not a percent');
  await assert.rejects(a.query(UPSERT_TERMS, terms(bond, { frequency: 'weekly' })), /payout_frequency/);
  await assert.rejects(a.query(UPSERT_TERMS, terms(bond, { face: 0 })), /face_value/);
  await assert.rejects(a.query(UPSERT_TERMS, terms(bond, { maturity: null })), /maturity_date/);
  await assert.rejects(a.query(INSERT_PAYOUT, [account, bond, '2027-02-27', 'bonus', 1]), /kind/);
  const [stranger] = await a.query(`INSERT INTO wealth_instruments(asset_class, symbol, name, currency, unit) VALUES ('bond', 'NOT-HELD', 'Not held', 'INR', 'unit') RETURNING id`);
  await assert.rejects(a.query(INSERT_PAYOUT, [account, stranger.id, '2027-02-27', 'interest', 1]), /foreign key/, 'a payout needs its holding');

  await a.query(UPSERT_TERMS, terms(bare));
  await a.query(INSERT_PAYOUT, [account, bare, '2027-02-27', 'interest', 1]);
  await a.query(`DELETE FROM wealth_holdings WHERE account_id = $1 AND instrument_id = $2`, [account, bare]);
  assert.deepEqual(await a.query(`SELECT 1 FROM wealth_bond_payouts WHERE instrument_id = $1`, [bare]), [], 'the payouts go with the holding');
  assert.equal((await a.query(`SELECT 1 FROM wealth_bond_terms WHERE instrument_id = $1`, [bare])).length, 1, 'the terms belong to the bond, not to one holding');
  await a.query(`DELETE FROM wealth_instruments WHERE id = $1`, [bare]);
  assert.deepEqual(await a.query(`SELECT 1 FROM wealth_bond_terms WHERE instrument_id = $1`, [bare]), [], 'the terms go with the bond');
});

test('0119: the Exa connection is added with its address and no key, and running the migration again changes nothing', async () => {
  const { a } = await bondHolding();
  const exa = await a.query(`SELECT provider, label, base_url, credential_enc, enabled FROM wealth_connections WHERE provider = 'exa'`);
  assert.deepEqual(exa, [{ provider: 'exa', label: 'Exa (web search)', base_url: 'https://api.exa.ai', credential_enc: null, enabled: true }]);
  assert.equal(findDestructiveSql(BOND_SQL), null, 'the migration deletes nothing');
  const audited = await a.query(`SELECT t.relname FROM pg_class t WHERE t.relname IN ('wealth_bond_terms', 'wealth_bond_payouts')
    AND EXISTS (SELECT 1 FROM pg_trigger g WHERE g.tgrelid = t.oid AND g.tgname = 'wealth_audit_cols')
    AND (SELECT count(*) FROM information_schema.columns c WHERE c.table_name = t.relname AND c.column_name IN ('crtd_dt', 'crtd_by', 'updt_dt', 'updt_by')) = 4 ORDER BY 1`);
  assert.deepEqual(audited.map(r => r.relname), ['wealth_bond_payouts', 'wealth_bond_terms'], 'both new tables carry the audit columns and trigger');
  await a.exec(BOND_SQL);
  assert.equal((await a.query(`SELECT count(*)::int AS n FROM wealth_connections WHERE provider = 'exa'`))[0].n, 1);
});
