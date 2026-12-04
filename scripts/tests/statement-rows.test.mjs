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
const rows = [{ day: '2026-10-23', time: '09:00', description: 'SHOP A', amount: '99.00', debit: true, sure: true }, { day: '2026-10-24', time: '10:09', description: 'PAYMENT', amount: '500.00', debit: false, sure: true }];
// user, mail, source, figures, origin, status, file name, rows
const save = (a, userId, ref, source, status, lines) => a.query(sql('UPSERT_STATEMENT_FIGURES'), [userId, ref, source, JSON.stringify({ 'Total Amount Due': '₹1.00' }), 'gmail', status, 'card.pdf', JSON.stringify(lines)]);

test('0072: a statement keeps its rows as one JSON array and the history shows how many', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  await save(a, me, 'mail000001', 'card', 'opened', rows);
  const [h] = await a.query(sql('FIND_STATEMENT_HISTORY'), [me]);
  assert.equal(Number(h.row_count), 2);
  assert.equal(h.accepted_at, null, 'not accepted yet');
  const [one] = await a.query(sql('FIND_STATEMENT_BY_ID'), [me, h.id]);
  assert.deepEqual(JSON.parse(one.lines), rows);
  const [type] = await a.query(`SELECT data_type FROM information_schema.columns WHERE table_name = 'wealth_statement_figures' AND column_name = 'lines'`);
  assert.equal(type.data_type, 'jsonb');
});

test('0072: reading the statement again keeps the rows when the new read has none, and replaces them when it has some', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  await save(a, me, 'mail000001', 'card', 'opened', rows);
  await save(a, me, 'mail000001', 'card', 'locked', []);
  let [h] = await a.query(sql('FIND_STATEMENT_HISTORY'), [me]);
  assert.equal(Number(h.row_count), 2, 'a locked read does not lose the rows');
  await save(a, me, 'mail000001', 'card', 'opened', [rows[0]]);
  [h] = await a.query(sql('FIND_STATEMENT_HISTORY'), [me]);
  assert.equal(Number(h.row_count), 1);
});

test('0072: accepting marks the statement for that user only, and a read after it keeps the accepted time', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  const other = await user('other@example.com');
  await save(a, me, 'mail000001', 'card', 'opened', rows);
  const [h] = await a.query(sql('FIND_STATEMENT_HISTORY'), [me]);
  await a.query(sql('MARK_STATEMENT_ACCEPTED'), [other, h.id]);
  assert.equal((await a.query(sql('FIND_STATEMENT_HISTORY'), [me]))[0].accepted_at, null, 'another user cannot accept it');
  await a.query(sql('MARK_STATEMENT_ACCEPTED'), [me, h.id]);
  const accepted = (await a.query(sql('FIND_STATEMENT_HISTORY'), [me]))[0].accepted_at;
  assert.notEqual(accepted, null);
  await save(a, me, 'mail000001', 'card', 'opened', rows);
  assert.notEqual((await a.query(sql('FIND_STATEMENT_HISTORY'), [me]))[0].accepted_at, null, 'read again: still accepted');
});

test('0072: the rows must be a JSON array', async () => {
  const { a, user } = await built();
  const me = await user('me@example.com');
  await assert.rejects(a.query(`INSERT INTO wealth_statement_figures(user_id, mail_ref, source, lines) VALUES ($1, 'mail000001', 's', '{"a":1}'::jsonb)`, [me]), /check|violates/i);
});
