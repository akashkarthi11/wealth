# Module 10 — Money lent & splits (people): build plan (draft)

Owner request, 2026-11-27: "ok next module lend".
Status: **phase 1 (read side and screen) approved and built locally 2026-11-27**; phases 2 to 4 not started. Nothing pushed.
Built: `people/list` and `people/refresh` (cached read, Kafka-or-direct refresh) in BSS, BFF and UI (`/people`); 9 reads, the figures ported from `api/_loans.js` and checked against the old function; no migration.
Corrections to this plan: the menu row already exists (`lending`, label People, `/people`, group Money, `active = false`): an admin switches it on in Menus by role. The shell badge belongs to the dashboard module (DSH-02) and is not part of phase 1. `links` and `hiddenTransactionIds` of the old overview are for the Transactions screen and are not in PPL-01.
Sources: `docs/plans/2026-11-26-module-migration-plan.md` §14, `docs/migration/api-list.md` (PPL-01 to PPL-17), `dtos.md`, `screens.md`, `tables.md`,
old code `api/_loans.js`, `api/_lendshare.js`, `api/_routes/loans.js`, `api/_routes/lend-view.js`. Nothing here is new business logic: it is the old behaviour moved to
BSS, BFF and UI, as in every module.

## 1. What the module is

People are the owner's own contacts (not app users). What a person owes = their shares of split bills + money lent (transfers or cash) − money paid back,
plus simple daily interest when a rate is set (repayments reduce interest first, then principal). Transfers stay transfers and bills stay expenses: the module only
adds them up per person, so no other total changes. Suggestions are offered, never created automatically.

Eight tables, all already in the database (no new table, column or migration is planned): `wealth_people`, `wealth_person_aliases`, `wealth_person_entries`,
`wealth_person_rollups`, `wealth_bill_splits`, `wealth_bill_split_shares`, `wealth_lend_requests`, `wealth_lend_comments`.

## 2. APIs (17, from the API list)

| Group | APIs |
|---|---|
| Read | PPL-01 `people/list` (people with what each owes and the due date, splits, suggestions, open requests) |
| People | PPL-02 `persons/save`, PPL-10 `persons/names`, PPL-11 `persons/merge`, PPL-12 `share/update` |
| Entries | PPL-03 `entries/create`, PPL-04 `entries/move`, PPL-05 `entries/note`, PPL-09 `records/update` (write off, undo, remove), PPL-14 `roundoff` |
| Splits | PPL-06 `splits/create`, PPL-07 `splits/cancel`, PPL-08 `shares/paid` |
| Requests | PPL-13 `requests/decide` (accept or decline "I've paid"; accepting can credit an account balance), PPL-15 `comments/create` |
| Public (no sign-in, link token only) | PPL-16 `public/view`, PPL-17 `public/paid` |

`entries/note` and `comments/create` exist in the old code but the old router does not register them (found in the migration plan). The new stack includes both.

## 3. Proposed phases (each ends with tests; nothing is pushed until "push")

1. **Read side:** `people/list` in BSS, BFF and UI: the Money lent screen (each person with what they owe and the due date, open a person for entries, splits, requests)
   and the shell badge count. Figures are computed by the same rules as `_loans.js` (largest-remainder split rounding, daily simple interest, repayment order).
   Cached read with Kafka-or-direct refresh under the nexus rules (§10, §10a).
2. **Writes on people and entries:** PPL-02, 03, 04, 05, 09, 10, 11, 14. Money-moving writes keep the old dry-run option where the old API had it.
3. **Splits:** PPL-06, 07, 08 with the bill-split maths and its tests.
4. **Requests and the public page:** PPL-12, 13, 15, 16, 17. The public page is the first screen with no sign-in and a link token: it needs its own rate limit, token
   check and no other data leaving (security class M controls apply; the exact controls are read from `growx-foundation` security before building).

## 4. Rules that apply to every phase

- Same layers and one constants file per project, no new packages or helper classes, comments of two lines at most.
- Every write goes through `setActor` (actor and user are then recorded in the audit log, migration 0063). Money is never changed without the owner's explicit action.
- Writes that change a list drop its cached read (nexus evict) so the screen shows the change at once.
- Every phase's tests cover the Redis-off and Kafka-off paths where a cache is used.

## 5. Open questions for the owner

1. Start with phase 1 (read side and screen) only, or phases 1 and 2 together?
2. Menu: a new top-level "Money lent" entry for users (not admin only), in the group "Your money" (module plan §5 row 14). Confirm the label and position.
3. Public page: confirm it may be served with no sign-in under `/l/[token]` and may only show that person's own summary (as the old page does).
4. Accepting "I've paid" can add to an account balance (PPL-13). Confirm this follows the old rule exactly (balance status stays as the old code sets it, never `pending_reconciliation`).

## 6. Phase 2 in detail: writes on people and entries (draft, waiting for approval)

Source: `api/_loans.js` (`savePerson`, `addPersonEntry`, `moveEntry`, `setEntryNote`, `setRecordStatus`, `savePersonName`, `mergePeople`, `roundOff`) and `api/_lib.js`
(`withActor`, `httpError`). Same behaviour, same checks, same messages in meaning. No migration, no new table or column.

### 6.1 The eight APIs

| ID | Path | Request fields | What it does and its checks (old rules) | Tables written |
|---|---|---|---|---|
| PPL-02 | `persons/save` | `personId` (empty = new), `name`, `kind`, `dueOn`, `annualRate` (a percentage 0 to 100, stored as a fraction), `status`, `hidden`, `note`, `dryRun` | New: a name is required; a name already in the list (any case) is refused (409). Change: only the fields sent; same name = no change; a rename keeps the old name as another name. `kind` is `personal` or `p2p_platform`; `status` is open, settled, written_off or removed; `dueOn` may be in the future; removing a person is refused while they have entries or shares | people, person_aliases |
| PPL-03 | `entries/create` | `personId` or `name`, `transactionIds` (link transfers: sent = lent, received = paid back) or `direction` + `amount` (+ `occurredOn`, `note`), `dryRun` | Linking: only the caller's transfers, not already linked, not split; a single transfer may force the direction. Cash: direction out or in, amount more than 0, date not in the future (default today). A name not in the list adds the person (a removed person comes back). Lending to a settled person re-opens them. A transfer's name becomes another name of the person | person_entries, people, person_aliases |
| PPL-04 | `entries/move` | `entryId`, `personId` or `name`, `dryRun` | Not for an entry closed by a round-off or a paid bill share; same person = no change | person_entries (and people if a new one is named) |
| PPL-05 | `entries/note` | `entryId`, `note` (empty clears; control characters become spaces; 200 characters) | The owner's description of an entry | person_entries |
| PPL-09 | `records/update` | `entryId` or `splitId` + `personId`, `status` (active, written_off, removed), `dryRun` | Entries: all three; a bill share: only active or written_off (cancel the split to undo it). Nothing closed by a round-off can change; same status = no change | person_entries, bill_split_shares |
| PPL-10 | `persons/names` | `personId`, `name`, `action` (add or remove) | Add: not the person's own name, not another person's name or other name (409, "merge instead"); remove: deletes that other name | person_aliases |
| PPL-11 | `persons/merge` | `fromId`, `intoId`, `dryRun` | Two different people; refused if both are in the same active split; moves entries, shares, requests, round-offs and other names to `intoId`, keeps `fromId`'s name as another name, marks `fromId` removed and clears its share link, re-opens `intoId` if settled. One transaction | people, person_entries, bill_split_shares, lend_requests, person_rollups, person_aliases |
| PPL-14 | `roundoff` | `personId`, `alreadyBack`, `newAmount`, `closedOn`, `note`, `dryRun` | Closes every counted open line of the person into one round-off record and carries one new amount forward as a "carried" entry (nothing if 0). Needs the person's figures (reuses the phase 1 maths). One transaction | person_rollups, person_entries, bill_split_shares |

`dryRun` on any of them returns what would be stored and writes nothing, as the old API did.

### 6.2 How it is built (same layers as every module)

- **Common:** request DTOs `PersonSaveRequestDto`, `PersonEntryRequestDto`, `EntryMoveRequestDto`, `EntryNoteRequestDto`, `RecordStatusRequestDto`, `PersonNameRequestDto`,
  `PersonMergeRequestDto`, `RoundOffRequestDto`, and one small result DTO per API as in `dtos.md` (`PersonDto`, `PersonEntryDto`, `PersonRollupDto`, boolean for records).
  New error codes from 6026 up (next free at build time) for: person not found, entry not found, name already in your people, person already linked, entry closed by round-off,
  remove entries first, name belongs to someone else, both in one split, nothing to round off, bad date or rate. Existing `INVALID_REQUEST` covers shape errors.
- **BSS:** one write DAO `IfWealthPeopleWriteDao` / `WealthPeopleWriteDaoImple` (each write is one `@Transactional` method that calls `setActor` first, so the audit log
  records the actor and the user, migration 0063), entities already exist from phase 1 plus `WealthPersonRollupEntity` writes; service `IfPeopleWriteService`;
  contract and controller `PeopleWriteServiceController`. SQL in `QueryConstants`; messages and limits in the constants file.
- **BFF:** contract, controller, validator (edge checks: id shape, lengths, direction values, rate range, `dryRun`), Feign methods, constants.
- **UI:** the People screen gets the actions: add or edit a person, add an amount (lent or paid back), link a suggested transfer, move, note, write off / undo / remove, other names, merge,
  round off. Forms follow the Connections screen layout (compact, phone first, one confirm for write-offs, merges and round-offs). The screen shows "saved" and refreshes.
- **Cache:** every write drops the user's `people` cached read (nexus evict) so the list shows the change at once.
- **Fix found while planning:** the phase 1 screen labels the person kind as `person` / `platform`; the data uses `personal` / `p2p_platform`. Fixed in this phase.

### 6.3 Tests

- Unit tests per service with a mocked DAO for every check above (not found, duplicates, closed by round-off, same-person no-ops, dry run writes nothing).
- A PGlite test per write on the real schema (all migrations): the SQL of each write, the round-off in one transaction (rollup row, closed lines, carried entry), merge (nothing lost),
  and the audit row records actor and user.
- The old JS function results are used as expected values where money is involved (round-off totals).

### 6.4 Order of work and gates

1. Owner approves this section (and answers 6.5).
2. Common DTOs and error codes, BSS write DAO and service with tests, BFF, then UI.
3. BSS and BFF suites, tsc, screenshots of the forms on phone and desktop, local restart.
4. Nothing pushed or deployed until "push". No migration.

### 6.5 Open questions for the owner

1. Writes are for the signed-in user only (actor `owner`). The old app also let an outside agent write; is that wanted here (it would need its own sign-in and rules), or leave it out?
2. Money-moving confirmations: write off, merge and round off ask "are you sure" once. Confirm.
3. Phase 2 includes PPL-05 `entries/note` although the old router did not register it (the new stack includes it, as agreed in the module plan). Confirm.
4. Should a write-off of a whole person (status written_off) be allowed from the screen in this phase, or only entry by entry?

## 7. Phase 3 in detail: split bills (draft)

Source: `createSplit`, `cancelSplit`, `markSharePaid`, `computeShares` in `api/_loans.js`. No migration.

| ID | Path | Request fields | What it does and its checks (old rules) | Tables written |
|---|---|---|---|---|
| PPL-06 | `splits/create` | `transactionId` (optional), `title`, `total`, `tax` or `taxPercent`, `occurredOn`, `mode` (equal or amounts), `includeMe` (default yes), `people` (up to 50: `personId` or `name`, `base` for amounts), `note`, `dryRun` | From a transaction: only the caller's expense, investment or "Transfer sent"; not linked to a person, not already split; the total must equal the transaction amount. The maths is checked **before** any new person is added, so a refused split leaves nothing behind. Equal: the amount before tax is spread with largest-remainder rounding so the parts add up to the paisa; amounts: each person's base is given, the owner's part is what is left (or they must add up when the owner is not in it); tax is shared in proportion to each part; `taxPercent` means tax is included in the total (18 % of 1,180 is 180). People not in the list are added; settled people are re-opened. One transaction | bill_splits, bill_split_shares, people |
| PPL-07 | `splits/cancel` | `splitId`, `dryRun` | Marks the split cancelled (kept for the record, no longer counted; nothing deleted); already cancelled = no change | bill_splits |
| PPL-08 | `shares/paid` | `splitId`, `personId`, `occurredOn`, `note`, `dryRun` | Adds a "paid back" entry for the person's share (amount = the share). Already paid = no change; closed by a round-off = refused; share must be more than 0; date not in the future | person_entries |

- The split maths (`computeShares`) is ported exactly and checked with the old function's results (equal and amounts modes, GST, odd paise).
- UI: a "Split a bill" form (title or pick a transaction, total, GST, people with amounts), "Mark paid" on a share, "Cancel split" with a confirm.
- Tests: service tests for every refusal; a PGlite test that a split writes one split and its shares in one transaction and that a second split of the same transaction is refused by the unique index.

## 8. Phase 4 in detail: share link, requests, comments and the public page (draft)

Source: `api/_lendshare.js`, `api/_routes/lend-view.js`. No migration (the columns and tables exist). This phase moves money and opens a no-sign-in page, so it has its own checkpoints.

| ID | Path | Access | What it does (old rules) | Tables written |
|---|---|---|---|---|
| PPL-12 | `share/update` | owner | `enabled` true makes a random 192-bit secret, stores only its SHA-256, and returns the link `/l/<secret>` **once**; a new link replaces the old one; false removes it | people |
| PPL-15 | `comments/create` | owner | The owner answers a remark on an entry or a share: 300 characters, control characters become spaces | lend_comments |
| PPL-13 | `requests/decide` | owner | **Decline:** marks it declined. **Accept:** amount (default the request), date not in the future, an account to credit (a bank account) or none = cash; records a "Transfer received" transaction on that account and a "paid back" entry; optionally adds the amount to the account's last recorded balance (new balance row `reported`, account status `stale`, never `pending_reconciliation`; refused when the account has no recorded balance); optionally closes the lend (default when the amount covers what is owed). One transaction; only a still-pending request can be decided (atomic conditional update), and the transaction's external reference `lend-request:<id>` is unique, so a double click cannot pay twice | lend_requests, transactions, person_entries, account_balances, accounts, people |
| PPL-16 | `public/view` | public (token) | Returns that one person's summary only: their lines, remarks, recent payment requests; no account names, no transfer text, nothing about anyone else | none |
| PPL-17 | `public/paid` | public (token) | "I've paid": amount more than 0, date not in the future and after 2000, method upi, bank, cash or other, note 200 characters; at most 3 waiting at a time (429) | lend_requests |
| PPL-18 (new, to add to the API list) | `public/comment` | public (token) | A remark from the person on one of their own rows: 300 characters, at most 20 a day per person (429). The old page already does this; the API list lacks it | lend_comments |

How the public page is built:
- Next.js page `/l/[token]`, outside the signed-in layout, server-rendered with `no-store`, `noindex`, `no-referrer`. The page calls the BFF with the token **in the request body** (never in a path or query), so it is not in the BSS access log.
- BFF and BSS public routes sit under `/lend-view` (the interceptor already treats that prefix as public). The token is validated (32 to 64 URL-safe characters) before any lookup; an unknown or revoked token gives the same generic "not valid" answer.
- Rate limits per client IP kept in the nexus cache (Redis, or internal memory when Redis is off): 10 payment requests and 30 comments an hour as in the old app, plus a limit on views. Errors are generic (S1.4 M16).
- No data leaves except the documented fields (M14); responses are DTOs, never entities (M4).

Security controls that apply (`growx-foundation` `references/security.md`, cited, not restated): M1 and M2 (every owner query scoped to the caller in the DAO), M3 (no identity from the body; the public routes resolve the person from the token), M4, M14 to M18 (allowlist request DTOs, generic errors, parameterised SQL, validation at the edge), M7 and M10 (state checked server-side, atomic conditional update), M9 (the unique reference above), M12 (money as `BigDecimal`), M13 (no token, link or amount echo in logs), and S1.7 auditability (every write through `setActor`; the public writes use actor `lend-link`, as the old app did).

Tests: service tests (accept with and without account, with and without balance, close-lend default, double decide, decline, bad token, rate limits), PGlite tests on the real schema with the external-balance guard triggers (0012, 0013) active, and a test that the public view never returns another person's data.

## 9. Whole module: order, gates and what I need from the owner

Order: phase 2, then 3, then 4. Each phase: code, tests, screenshots, local restart, then a short report. Nothing is pushed until "push". No migration in any phase.

Gates:
1. Approval of this plan (sections 6 to 8) and the answers below.
2. Phase 4 `requests/decide` and the public page are reviewed on their own before they are called done (money movement and a no-sign-in surface).
3. The Menus screen switch for People is an admin action in the app, not a migration.

Answers I need (defaults in brackets):
1. Phase 2 questions in 6.5 [signed-in user only; confirm on write-off, merge and round-off; include `entries/note`; allow a whole-person write-off].
2. Add PPL-18 `public/comment` to the API list, since the old public page has it [yes].
3. Accepting an "I've paid" request may add the amount to a bank account's balance exactly as the old rule above says: `reported` row, account `stale`, refused when no balance exists [same as old].
4. Public page host: the Vercel UI under `/l/<token>`, as today [yes].
5. Build all three phases in one go with the checkpoints above, or stop after each phase for your "go on" [stop after each phase].
