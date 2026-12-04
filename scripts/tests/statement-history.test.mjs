// 0071: the statement history is kept in the figures table, with a state per statement, and has its own submenu under Transactions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

const UPSERT = `INSERT INTO WEALTH_STATEMENT_FIGURES (USER_ID, MAIL_REF, SOURCE, FIGURES, ORIGIN, STATUS, FILE_NAME, RECEIVED_AT) VALUES (CAST($1 AS UUID), $2, $3, CAST($4 AS JSONB), $5, $6, $7, COALESCE(CAST($8 AS TIMESTAMPTZ), NOW()))
  ON CONFLICT (USER_ID, MAIL_REF, SOURCE) DO UPDATE SET FIGURES = EXCLUDED.FIGURES, STATUS = EXCLUDED.STATUS, FILE_NAME = EXCLUDED.FILE_NAME, READ_AT = NOW(), UPDT_DT = NOW()`;

test('a locked statement is a row with no figures, and opening it later turns the same row into an opened one', async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('s@example.com', 'x') RETURNING id`);
  await a.query(UPSERT, [u.id, 'mail-0001', 'hdfc_card_statement', '{}', 'gmail', 'locked', 'hdfc_card_statement.pdf', null]);
  let [row] = await a.query(`SELECT status, origin, figures, received_at IS NOT NULL AS has_received FROM wealth_statement_figures WHERE user_id = $1`, [u.id]);
  assert.deepEqual([row.status, row.origin, row.figures, row.has_received], ['locked', 'gmail', {}, true]);
  const [{ received_at: first }] = await a.query(`SELECT received_at FROM wealth_statement_figures WHERE user_id = $1`, [u.id]);

  await a.query(UPSERT, [u.id, 'mail-0001', 'hdfc_card_statement', '{"Total Amount Due":"₹1.00"}', 'gmail', 'opened', 'hdfc_card_statement.pdf', null]);
  [row] = await a.query(`SELECT status, figures FROM wealth_statement_figures WHERE user_id = $1`, [u.id]);
  assert.equal(row.status, 'opened');
  assert.deepEqual(row.figures, { 'Total Amount Due': '₹1.00' });
  assert.equal((await a.query(`SELECT count(*)::int AS n FROM wealth_statement_figures`))[0].n, 1, 'the same statement is one row');
  assert.deepEqual((await a.query(`SELECT received_at FROM wealth_statement_figures`))[0].received_at, first, 'first seen is kept');
});

test('the origin and status are checked, existing rows read as opened Gmail statements, and the submenu sits under Transactions', async () => {
  const { a } = await freshDb();
  const all = loadMigrations(MIGRATIONS_DIR);
  await applyMigrations(a, all.filter(m => m.id < '0071'), { log: () => {} });
  const [u] = await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ('s@example.com', 'x') RETURNING id`);
  await a.query(`INSERT INTO wealth_statement_figures(user_id, mail_ref, source, figures) VALUES ($1, 'mail-old-1', 'old', '{}')`, [u.id]);
  await applyMigrations(a, all, { log: () => {} });
  const [old] = await a.query(`SELECT origin, status, received_at IS NOT NULL AS has FROM wealth_statement_figures WHERE mail_ref = 'mail-old-1'`);
  assert.deepEqual([old.origin, old.status, old.has], ['gmail', 'opened', true]);
  await assert.rejects(a.query(UPSERT, [u.id, 'mail-0002', 'x', '{}', 'fax', 'opened', null, null]), /check|violates/i);
  await assert.rejects(a.query(UPSERT, [u.id, 'mail-0003', 'x', '{}', 'upload', 'maybe', null, null]), /check|violates/i);
  const [menu] = await a.query(`SELECT parent_key, route, admin_only, active FROM wealth_menus WHERE menu_key = 'statement-history'`);
  assert.deepEqual([menu.parent_key, menu.route, menu.admin_only, menu.active], ['transactions', '/transactions/statements', false, true]);
});
