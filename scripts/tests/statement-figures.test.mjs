import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadMigrations, applyMigrations } from '../db/migrations-lib.mjs';
import { freshDb, MIGRATIONS_DIR } from './helpers/pglite.mjs';

// The statement queries are read from the BSS source, so what is tested is what runs.
const SOURCE = new URL('../../../wealth-bss-dev/src/main/java/com/wealth/bss/query/QueryConstants.java', import.meta.url);
const TEXT = fs.readFileSync(SOURCE, 'utf8');
const constant = name => {
  const start = TEXT.indexOf(`String ${name} =`);
  assert.ok(start > 0, `${name} not found`);
  const body = TEXT.slice(start + `String ${name} =`.length, TEXT.indexOf(';\n', start));
  return [...body.matchAll(/"((?:[^"\\]|\\.)*)"|\b([A-Z][A-Z0-9_]{2,})\b/g)].map(m => (m[1] !== undefined ? m[1] : constant(m[2]))).join('');
};
const sql = name => {
  let n = 0;
  return constant(name).replace(/\?/g, () => `$${++n}`).replace(/CAST\(\$(\d+) AS UUID\)/g, '$$$1::uuid').replace(/CAST\(\$(\d+) AS JSONB\)/g, '$$$1::jsonb');
};

const built = async () => {
  const { a } = await freshDb();
  await applyMigrations(a, loadMigrations(MIGRATIONS_DIR), { log: () => {} });
  const user = async email => (await a.query(`INSERT INTO wealth_users(email, password_hash) VALUES ($1, 'x') RETURNING id`, [email]))[0].id;
  return { a, user };
};
// user, mail, source, figures, origin, status, file name, rows
const save = (a, userId, ref, source, figures) => a.query(sql('UPSERT_STATEMENT_FIGURES'), [userId, ref, source, JSON.stringify(figures), 'gmail', 'opened', null, '[]']);

test('0070: a statement keeps all its figures in one JSON column, whatever labels the bank uses', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  await save(a, me, 'mail000001', 'hdfc_card_Nov_2026', { 'Total Amount Due': '₹250.75', 'Due Date': '12 Dec, 2026', 'Available Credit Limit': '₹20,000' });
  await save(a, me, 'mail000002', 'slice_statement_Oct_2026', { 'Closing Balance': '₹40,000.00 Cr' });
  const rows = await a.query(sql('FIND_STATEMENT_FIGURES'), [me]);
  assert.equal(rows.length, 2);
  const hdfc = rows.find(r => r.source === 'hdfc_card_Nov_2026');
  assert.deepEqual(JSON.parse(hdfc.figures), { 'Total Amount Due': '₹250.75', 'Due Date': '12 Dec, 2026', 'Available Credit Limit': '₹20,000' });
  assert.deepEqual(Object.keys(JSON.parse(rows.find(r => r.source === 'slice_statement_Oct_2026').figures)), ['Closing Balance']);
  const [type] = await a.query(`SELECT data_type FROM information_schema.columns WHERE table_name = 'wealth_statement_figures' AND column_name = 'figures'`);
  assert.equal(type.data_type, 'jsonb');
});

test('0070: reading the same statement again replaces its figures and does not add a row', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  await save(a, me, 'mail000001', 'hdfc_card_Nov_2026', { 'Total Amount Due': '₹100.00' });
  await save(a, me, 'mail000001', 'hdfc_card_Nov_2026', { 'Total Amount Due': '₹250.75', 'Due Date': '12 Dec, 2026' });
  const rows = await a.query(sql('FIND_STATEMENT_FIGURES'), [me]);
  assert.equal(rows.length, 1);
  assert.deepEqual(JSON.parse(rows[0].figures), { 'Total Amount Due': '₹250.75', 'Due Date': '12 Dec, 2026' });
});

test('0070: a user sees only their own statements, newest first, and they go with the user', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  await save(a, me, 'mail000001', 'first', { A: '1' });
  await a.query(`UPDATE wealth_statement_figures SET read_at = now() - interval '2 days' WHERE mail_ref = 'mail000001'`);
  await save(a, me, 'mail000002', 'second', { B: '2' });
  await save(a, other, 'mail000003', 'theirs', { C: '3' });
  assert.deepEqual((await a.query(sql('FIND_STATEMENT_FIGURES'), [me])).map(r => r.source), ['second', 'first']);
  assert.deepEqual((await a.query(sql('FIND_STATEMENT_FIGURES'), [other])).map(r => r.source), ['theirs']);
  await a.query(`DELETE FROM wealth_users WHERE id = $1`, [other]);
  assert.equal((await a.query(sql('FIND_STATEMENT_FIGURES'), [other])).length, 0);
});

test('0070: the figures must be a JSON object and the references are checked; the table has the audit trigger', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  await assert.rejects(a.query(`INSERT INTO wealth_statement_figures(user_id, mail_ref, source, figures) VALUES ($1, 'mail000001', 's', '[1,2]'::jsonb)`, [me]), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_statement_figures(user_id, mail_ref, source, figures) VALUES ($1, 'x', 's', '{}'::jsonb)`, [me]), /check|violates/i);
  await assert.rejects(a.query(`INSERT INTO wealth_statement_figures(user_id, mail_ref, source) VALUES ($1, 'mail000001', '')`, [me]), /check|violates/i);
  const trig = await a.query(`SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.wealth_statement_figures'::regclass AND tgname = 'wealth_audit_cols'`);
  assert.equal(trig.length, 1);
});
