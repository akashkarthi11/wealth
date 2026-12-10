# Plan: change a transaction's category, and remember it for the same payee (2026-12-09)

Owner request: "category setting in transaction option. we can set category for transaction, same payment set auto to that category."
Decisions (owner: "go" to the recommendations): payee match by the payee name in the description, ignoring case, numbers and
reference noise; past transactions are changed only when the owner agrees, with the count shown first.

## Today
- A transaction's category can only be set when it is created or imported. No API changes it afterwards (only create and delete).
- Imports (Gmail, SMS, statements) all pass `TransactionWorkflowServiceImple`; it already reuses the category of an earlier transaction
  with exactly the same description ("payee memory", `findLearnedCategory`).

## What is built
- **Table `wealth_category_rules`** (migration 0121): one row per user, payee key and kind (`expense`, `income`, ...) giving a category.
  Unique per (user, payee key, kind). Audit columns like every table. Additive; safe to run twice.
- **Payee key** (`PayeeKey`, pure): lower case, letters only, noise words dropped (upi, imps, neft, pos, ref, ...), first three words.
  "SWIGGY*ORDER 8841" and "SWIGGY*ORDER 9920" are both `swiggy order`.
- **APIs** (BSS under `transactions/category`, BFF the same): `set` (change one transaction; optionally save the rule; optionally change the
  earlier ones of the same payee and kind), `similar` (the payee key, how many earlier ones would change, the rule now in force),
  `rules` (list), `rule/delete` (remove a rule; changes no transaction).
- **Import**: before the old exact-description memory, a rule for the payee and kind sets the category, but only where the import would
  have used a default (blank, Bank SMS, Bank alert, Bank statement), as the old memory does.
- **Not touched**: a transaction in the categories `Lend repayment` and `Interest` (other ledgers point at them) cannot be re-categorised;
  its kind never changes; balances never change.
- **Screen**: an opened transaction gets "Change category": a category field (the ones in use are offered), "Use it for every payment to
  <payee>" (on), "Also change N earlier payments" (shown only when N > 0). A rules list sits under Transactions.

## Needs the owner's word before it goes live
Migration 0121 on the main database and Aiven (backup first), push common then BSS and BFF, deploy the UI.
