# Data model: user at the core

How every money table hangs from the user, in the shape the owner asked for (2026-11-26):

- user → bank → account → balance
- user → investment → type
- user → bank → liability (card, loan)
- user → bank → account → interest

It builds on the account model already in production since 2026-11-10 ([account hierarchy model](../plans/2026-11-10-account-hierarchy-model.md),
migrations 0003–0004). Structure read from the live schema (read only) on 2026-11-26; columns in [tables.md](tables.md). The new database has no
accounts yet (data moves at the cut-over), so the examples below come from the 2026-11-10 sample of the old database.

## 1. The tree

```
user                                   wealth_users
└─ bank (institution)                  today: wealth_accounts.bank_name (text) — see §3
   └─ account                          wealth_accounts (one row per real account; subtype_code → wealth_account_subtypes)
      │
      ├─ CASA: savings, current        valued by balance
      │  ├─ balance                    wealth_account_balances (history, PK account_id + as_of)
      │  │                             latest: view wealth_v_latest_balances
      │  ├─ interest                   wealth_interest_links (rate setup, payout account)
      │  │  ├─ product                 wealth_interest_products (per user and provider)
      │  │  ├─ rate                    wealth_interest_rates
      │  │  └─ accrual                 wealth_interest_ledger (per day or month, per account)
      │  ├─ splits                     wealth_account_splits → _split_balances, _split_moves
      │  └─ transactions               wealth_transactions
      │
      ├─ INVESTMENT                    the "bank" is the platform: Angel One, INDmoney, Paytm, EPFO
      │  ├─ type (subtype)             demat_equity, mutual_fund, us_brokerage, digital_gold, digital_silver   valued by holdings
      │  │  └─ holding                 wealth_holdings (PK account_id + instrument_id: quantity, invested value)
      │  │     └─ instrument           wealth_instruments (shared by every user: LT, NVDA, GOLD …)
      │  │        └─ price             wealth_instrument_prices (latest: view wealth_v_latest_prices)
      │  ├─ type (subtype)             fixed_deposit, provident_fund                                          valued by balance
      │  │  ├─ balance                 wealth_account_balances
      │  │  ├─ FD terms                columns fd_* on wealth_accounts
      │  │  └─ interest                same as CASA
      │  └─ broker cash                wealth_broker_ledger
      │
      └─ LIABILITY: credit_card, credit_line, loan    valued by balance (amount owed)
         ├─ balance (outstanding)      wealth_account_balances
         ├─ dues                       wealth_recurring_obligations → wealth_planned_bills, wealth_payment_occurrences
         ├─ card offers and rewards    wealth_account_offers → wealth_offer_uses; wealth_reward_programs
         └─ transactions               wealth_transactions
```

Also on the account, for any type: `wealth_subscriptions` (mandates), `wealth_lend_requests` (money back into this account). In total **14 tables point
at an account**.

**User-level only** (they belong to the person, not to an account): `wealth_people` and the rest of People, `wealth_bill_splits`, `wealth_category_symbols`,
`wealth_templates`, `wealth_upload_screenshots`, `wealth_snapshots`, `wealth_role_menus`, the Stock Advisor tables, `wealth_provider_api_keys`.

```mermaid
erDiagram
  wealth_users ||--o{ wealth_accounts : owns
  wealth_account_subtypes ||--o{ wealth_accounts : "type (CASA, INVESTMENT, LIABILITY)"
  wealth_accounts ||--o{ wealth_account_balances : "balance history"
  wealth_accounts ||--o{ wealth_holdings : holds
  wealth_instruments ||--o{ wealth_holdings : "is held as"
  wealth_instruments ||--o{ wealth_instrument_prices : priced
  wealth_accounts ||--o{ wealth_interest_links : "interest setup"
  wealth_interest_products ||--o{ wealth_interest_links : product
  wealth_accounts ||--o{ wealth_interest_ledger : "interest accrued"
  wealth_accounts ||--o{ wealth_transactions : "money moves"
  wealth_accounts ||--o{ wealth_recurring_obligations : "dues (cards, loans)"
  wealth_recurring_obligations ||--o{ wealth_planned_bills : bills
  wealth_accounts ||--o{ wealth_account_offers : offers
```

## 2. The four paths

| Path asked for | Tables | Key that holds it together |
|---|---|---|
| user → bank → account → balance | users → accounts (`bank_name`) → account_balances | `accounts.user_id`; balances PK `(account_id, as_of)`: one balance per account per moment |
| user → investment → type | users → accounts (category INVESTMENT) → subtypes → holdings → instruments → prices | holdings PK `(account_id, instrument_id)`: an account holds an instrument once |
| user → bank → liability (card, loan) | users → accounts (category LIABILITY: credit_card, credit_line, loan) → account_balances (owed), obligations, bills | same as balance; a card is an account, not a separate table |
| user → bank → account → interest | users → accounts → interest_links → interest_products, interest_rates → interest_ledger | links PK `(account_id, product_id, partition_key)` |

`user_id` is stored on the account; children reach the user through the account. Tables that also carry `user_id` (for example
`wealth_transactions`, `wealth_interest_ledger`) use a composite foreign key `(user_id, account_id) → accounts(user_id, id)`, so a row can never point
at another user's account.

## 3. Gaps against the asked shape

### 3.1 Bank is text, not a table

The bank is `wealth_accounts.bank_name`, free text. Two accounts at the same bank are linked only by spelling, so "HDFC Bank" and "HDFC" become two
banks, and a bank's details (logo, IFSC prefix, kind) have nowhere to live.

| Option | What changes | Effect |
|---|---|---|
| **A. Group by `bank_name` (no schema change)** | `accounts/list` returns banks → accounts, grouped by a normalised name (trimmed, case-insensitive) | Works now; spelling variants still split a bank |
| **B. Bank table** | New shared table `wealth_institutions` (`id`, `name`, `kind`: bank, broker, platform, government; unique on the normalised name), `wealth_accounts.institution_id` → it, backfilled from `bank_name` | One row per bank for everyone (like instruments); no spelling duplicates. A schema change |

The schema is frozen until the cut-over (design D-1, D7) and the old app still writes `bank_name`. **Recommended:** A now; B at the cut-over, when the
old app stops writing. If B is wanted earlier, the column is added nullable and kept in step with `bank_name` until then.

This also weakens the duplicate guard: the same account is stopped by the unique index `(user_id, bank_name, masked_identifier)`, which a different
spelling of the bank gets past.

### 3.2 The type is stored twice, and may be empty

`wealth_accounts` has `subtype_code` (v2, the real type, foreign key to `wealth_account_subtypes`) and `account_type` (v1 text, default `'savings'`,
with its own index). `subtype_code` is nullable. The new code reads and writes `subtype_code` only and treats an account without one as a data-quality
issue; at the cut-over `subtype_code` becomes `NOT NULL` and `account_type` is dropped. `scripts/db/audit-duplicates.sql` should gain a check for
accounts whose two types disagree.

### 3.3 Interest rows repeat the account as text

`wealth_interest_ledger` has `account_id` and `product_id`, and also `provider`, `product_key`, `account_key` as text from before the account model.
The new code uses the ids only; the text columns are dropped after the cut-over ([db-review.md](db-review.md) §5).

### 3.4 Balance copied on the account

`wealth_accounts.current_balance`, `balance_as_of`, `balance_status` copy the latest balance. The new code reads `wealth_v_latest_balances` only
([db-review.md](db-review.md) §5).

## 4. How the APIs follow the tree

| API | Returns |
|---|---|
| ACC-01 `accounts/list` | user → banks → accounts, each account with its type, category and latest balance and status; totals per bank and per category (CASA, INVESTMENT, LIABILITY) |
| ACC-02 `accounts/detail` | one account with its balance history, interest setup and this month's interest, splits, latest transactions |
| INV-01 `investments/holdings/list` | user → investment type → account (platform) → holdings with instrument and latest price |
| INT-01 `interest/view` | user → bank → account → rate, accrued and credited |
| OBL-02 `obligations/bills/list` | liabilities' dues per account |

DTO shape for ACC-01 (replaces the flat list in [dtos.md](dtos.md) §5):

```
AccountsOverviewDto
  totals: { casa, investment, liability, netWorth }        each a BigDecimal with the weakest status among its parts
  banks: List<BankDto>
    BankDto { name, totals: { casa, investment, liability }, accounts: List<AccountDto> }
```

## 5. Rules that keep the tree clean

- An account has exactly one type (`subtype_code`) and its category comes from the type, never stored twice (today: §3.2).
- A balance belongs to one account and one moment; history is never overwritten (`rules.md` §2).
- Holdings are per account and instrument; the instrument and its prices are shared, stored once for everyone.
- Every query starts from the user: `WHERE user_id = ?` on the account, then down the tree by id. Each step has an index on its parent key
  ([db-review.md](db-review.md) lists the few that do not).

## 6. Audit columns (GrowX names)

Every table records who and when, with the names of the GrowX `GenericEntity` (`crtdDt`, `crtdBy`, `updtDt`, `updtBy`). Migration
`scripts/migrations/0054_audit_columns.sql` adds them; it is written and tested in the in-memory database but **not applied to any real database yet**.

| Entity field | Column | Type | Meaning |
|---|---|---|---|
| `crtdDt` | `crtd_dt` | timestamptz | when the row was created |
| `updtDt` | `updt_dt` | timestamptz | when it last changed |
| `crtdBy` | `crtd_by` | integer | user number of the creator; **1 = system** (cron and jobs) |
| `updtBy` | `updt_by` | integer | user number of the last writer; 1 = system |

Decisions that make it fit Wealth:
- **No time stored twice.** Most tables already have `created_at` and `updated_at`. They keep them: `crtd_dt` and `updt_dt` are added only to tables
  that lack them, and the entity reads the existing columns under the GrowX names (`CREATED_AT AS CRTD_DT`, `UPDATED_AT AS UPDT_DT`). After the cut-over
  they can be renamed so every table uses the same names.
- **User number.** GrowX keeps `crtd_by` as an integer, but Wealth user ids are UUIDs. `wealth_users` gets `user_no` (identity, starting at 2; 1 is the
  system). The trigger turns the writer's UUID into that number with one indexed lookup.
- **One trigger, `wealth_audit_cols`.** Before every insert or update it sets the times and the two `by` columns, so the old app, agents, cron and the
  new BSS are all stamped without each writer remembering to. An update that changes nothing leaves the row alone. `crtd_*` never change.
- **Who is "the writer".** The BSS sets `wealth.actor` and `wealth.user_id` in the transaction (`WealthBaseDaoImple.setActor`; a Kafka consumer sets
  the user id from the event before it calls the service). `cron` is recorded as user 1. The old app sets only the actor, so its owner and agent writes
  leave the `by` columns empty and its cron writes get 1; this ends when the old app is retired.
- **Left out:** `wealth_schema_migrations`, `wealth_audit_log` (append-only), `wealth_data_version`, and `wealth_role_menus` (it already has `updated_by`
  and `updated_at`).
- **Existing rows** keep empty audit values; nothing is backfilled or guessed.

**Keeping it maintained (the DB scripts):**
- A new table calls `SELECT wealth_add_audit('wealth_new_table');` at the end of its migration. That adds whichever of the four columns the table lacks
  and installs the trigger.
- `scripts/db/check-audit-columns.sql` (read only) lists any table without the columns or the trigger, and any table that has both `created_at` and
  `crtd_dt`. It should return 0 rows after every migration.
- `scripts/tests/audit-columns.test.mjs` proves the rules (user number, system user 1, created never changes, no-op update, new table).
- Reading the `crtd_by` and `updt_by` columns in the BSS queries is added in the same change that applies the migration, because the columns do not
  exist in the database until then.
