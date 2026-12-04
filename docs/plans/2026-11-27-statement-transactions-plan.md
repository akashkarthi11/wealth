# Bank transactions from alerts and statements, without duplicates (plan, draft)

Owner request, 2026-11-27: "storage user bank account data that has normal transaction and statement transaction, no duplicate data in there; you can use workflow table, if transaction is doubt move there".
Status: **owner's answers 2026-11-27: new workflow table, keep the alert row when a statement line matches it; and: a line with no doubt goes straight to the transactions table, only a duplicate-looking or fake-looking line goes to review, and review is on the Data quality screen.** Built locally (not applied to Neon, not pushed): migration 0068 (`wealth_transaction_workflow`) and 0069 (Data quality menu row); one import service for alerts and statements; Data quality screen. **Not built:** the statement line readers (they need real statement text from each bank).

**Changes from the draft after the owner's message:** the review list moved from Connections to Data quality; an alert with no doubt is now stored at once as `accepted` (it never waits for Accept); an alert or line whose account cannot be placed is stored unassigned, not held; the only reasons for review are `possible_duplicate`, `suspicious` (for example dated more than a day ahead) and `parse_unsure`.

## 1. What exists today

- **Alert transactions** (Gmail bank alerts): stored in `wealth_transactions` when the user presses Accept (`external_ref` = `gmail:<message id>`, kind, category, amount, day, account if the last digits match; `review_status` starts `pending`).
  A repeated reference is refused by the unique index (`user_id`, `external_ref`), so the same alert never lands twice.
- **Statement PDFs** (Gmail, opened with the saved PAN and date of birth): today only labelled **figures** are read (closing balance, total due ...), kept with the connection. No statement line is stored as a transaction.
- **Duplicates and doubt in the data model:** `wealth_transactions.duplicate_of` (a row marked as a copy of another) and `review_status` (`pending`, accepted, `dismissed`). There is **no workflow table**; `wealth_sync_issues` (a log) and `wealth_data_quality_acceptances` (accepted issues) are the only neighbours.

## 2. Design

**One store.** Every bank transaction, whether it came from an alert, a statement or was typed, lives in `wealth_transactions`. Where it came from is in `external_ref` (`gmail:<id>` for an alert, `stmt:<hash>` for a statement line). No second copy of a transaction anywhere.

**A statement line is matched before it is stored.** For each line read from a statement (date, description, amount, direction, and the account the statement is for):
1. **Same account** = the statement's last digits or card number matches one account's `masked_identifier`. No match = doubt (reason `no_account`).
2. **Same transaction** = same account, same amount, same direction, date within one day (alert time and posting date differ). Then:
   - exactly one match, and not already marked: it is the same payment. **Nothing new is stored**; the existing row stays (and keeps its alert reference). The statement line counts as confirmation.
   - the same line already imported before (`stmt:<hash>` exists): refused by the unique index, so reading the statement twice stores nothing twice.
   - more than one match, or amount and date match but the description is very different: **doubt** (reason `possible_duplicate`).
3. **No match at all**: stored as a new transaction (`stmt:` reference, `pending` review), because the alert never arrived.
4. **A line the reader is not sure about** (amount or date not clearly read): **doubt** (reason `parse_unsure`).

**The workflow table (only for doubt).** A line in doubt is **not** stored in `wealth_transactions`. It goes to a new table, `wealth_transaction_workflow`, one row per doubtful line:
`id`, `user_id`, `source` (statement), `source_ref` (the `stmt:` hash), the line as read (`kind`, `amount`, `occurred_on`, `description`, `account_id` or the digits seen), `reason`
(`no_account`, `possible_duplicate`, `parse_unsure`), the candidate transaction ids it may duplicate, `status` (`open`, `accepted`, `merged`, `dismissed`), who decided and when, and the audit columns.
The user sees these on the Transactions screen under "Needs your decision", with the matching candidates beside the line, and chooses:
- **It is the same one** (merge): the line is dropped and the candidate stays; row status `merged`.
- **It is a new one** (accept): the line is inserted into `wealth_transactions` (with its `stmt:` reference), row status `accepted`.
- **Ignore** (dismiss): nothing is stored; row status `dismissed`. The same line is never asked again (its `source_ref` stays in the workflow table).

**Nothing changes a balance.** As today (rules §1), accepting or merging a transaction never writes an account balance.

## 3. What this needs

- **A migration** adding `wealth_transaction_workflow` (new table, with audit trigger): needs the owner's approval and a snapshot rule (new table, nothing to snapshot).
- **A statement line reader**: today's reader returns labelled figures only. Statement lines are laid out differently by each bank (Slice, Unity Bank, HDFC card, Bank of India). I will not guess the layouts: I need the real text lines of each statement to write and test a reader.
- BSS: the match and store service, the workflow DAO and its decide API; BFF routes; UI: "Needs your decision" on Transactions.
- Tests: matching rules (one match, many, none, repeated read, description differs), the decide actions, and the unique index on real schema (PGlite).

## 4. Questions for the owner

1. Workflow table: new table `wealth_transaction_workflow` as above, or use only the columns that exist (`review_status`, `duplicate_of`) with the doubtful lines stored in `wealth_transactions` as `pending`? Default: the new table, as you said.
2. Which statements first, and can you give me the text of a few lines from each (account numbers hidden)? Without them I cannot write a safe reader.
3. When a statement line matches an alert, keep the alert row only (default), or keep the statement row and mark the alert as the copy?
