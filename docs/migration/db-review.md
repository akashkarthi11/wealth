# Database review: duplicates and indexes

Generated with [tables.md](tables.md) from the live schema (read only), 2026-11-26. Checks are mechanical; each finding is confirmed against the queries before anything changes. The schema is frozen until the cut-over (design D-1), so fixes go in as normal migrations after it, unless the owner decides otherwise.

## 1. Business tables keyed only by a generated `id` (4)

Tables whose primary key is already a natural key (for example `(account_id, as_of)`) cannot hold the same row twice and are not listed. These have only a generated `id` and no other unique key, so nothing in the database stops a repeat. Each needs a natural key, or the service must check before insert (and say so in its module section).

- `wealth_account_offers`
- `wealth_lend_requests`
- `wealth_person_rollups`
- `wealth_reward_events`

Logs, queues and runs, where repeated rows are expected: `wealth_api_audit`, `wealth_audit_log`, `wealth_data_version`, `wealth_job_queue`, `wealth_job_runs`, `wealth_lend_comments`, `wealth_price_history`, `wealth_scheduled_job_runs`, `wealth_schema_migrations`, `wealth_stock_advisor_agent_outputs`, `wealth_stock_advisor_data_collection_runs`, `wealth_stock_advisor_evaluations`, `wealth_stock_advisor_predictions`, `wealth_sync_issues`.

## 2. Tables with `user_id` but no index that starts with it (3)

Every BSS query filters by `user_id` (design D-4), so these are scanned in full as they grow.

- `wealth_account_splits`
- `wealth_interest_products` (only a partial index leads with user_id)
- `wealth_market_prices`

## 3. Foreign keys with no index that starts with the column (34)

Joins and deletes on the parent scan the child table.

- `wealth_account_balances` FK (source_snapshot_id) → wealth_snapshots(id)
- `wealth_account_offers` FK (account_id) → wealth_accounts(id)
- `wealth_account_offers` FK (receive_account_id) → wealth_accounts(id)
- `wealth_account_split_moves` FK (transaction_id) → wealth_transactions(id)
- `wealth_account_splits` FK (user_id) → wealth_users(id)
- `wealth_accounts` FK (subtype_code) → wealth_account_subtypes(code)
- `wealth_bill_split_shares` FK (rollup_id) → wealth_person_rollups(id)
- `wealth_broker_ledger` FK (account_id) → wealth_accounts(id)
- `wealth_email_imports` FK (user_id, transaction_id) → wealth_transactions(user_id, id)
- `wealth_holdings` FK (source_snapshot_id) → wealth_snapshots(id)
- `wealth_interest_ledger` FK (source_rate_id) → wealth_interest_rates(id)
- `wealth_interest_ledger` FK (supersedes_id) → wealth_interest_ledger(id)
- `wealth_interest_ledger` FK (user_id, account_id) → wealth_accounts(user_id, id)
- `wealth_interest_ledger` FK (user_id, transaction_id) → wealth_transactions(user_id, id)
- `wealth_interest_links` FK (payout_account_id) → wealth_accounts(id)
- `wealth_lend_requests` FK (account_id) → wealth_accounts(id)
- `wealth_lend_requests` FK (transaction_id) → wealth_transactions(id)
- `wealth_market_prices` FK (user_id) → wealth_users(id)
- `wealth_offer_uses` FK (receive_account_id) → wealth_accounts(id)
- `wealth_payment_occurrences` FK (user_id, transaction_id) → wealth_transactions(user_id, id)
- `wealth_person_entries` FK (rollup_id) → wealth_person_rollups(id)
- `wealth_person_entries` FK (rollup_ref) → wealth_person_rollups(id)
- `wealth_person_entries` FK (split_id) → wealth_bill_splits(id)
- `wealth_planned_bills` FK (user_id, account_id) → wealth_accounts(user_id, id)
- `wealth_recurring_obligations` FK (user_id, account_id) → wealth_accounts(user_id, id)
- `wealth_recurring_obligations` FK (user_id, mandate_id) → wealth_subscriptions(user_id, id)
- `wealth_reward_events` FK (transaction_id) → wealth_transactions(id)
- `wealth_reward_programs` FK (account_id) → wealth_accounts(id)
- `wealth_role_menus` FK (updated_by) → wealth_users(id)
- `wealth_stock_advisor_data_sources` FK (instrument_id) → wealth_instruments(id)
- `wealth_stock_advisor_data_sources` FK (run_id) → wealth_stock_advisor_data_collection_runs(id)
- `wealth_stock_advisor_predictions` FK (run_id) → wealth_stock_advisor_runs(id)
- `wealth_subscriptions` FK (user_id, obligation_id) → wealth_recurring_obligations(user_id, id)
- `wealth_subscriptions` FK (user_id, source_account_id) → wealth_accounts(user_id, id)

## 4. Indexes covered by another index (0)

Kept only if a plan shows they are used; otherwise they slow writes for nothing.


## 5. The same fact stored in two models (v1 and v2)

Not found by the checks above; taken from the old code. The v2 account model is the default (2026-11-11), but v1 tables are still written:

- Prices: the daily refresh writes `wealth_market_prices` (v1, per legacy asset) and `wealth_instrument_prices` (v2, per instrument) (`refresh-market-prices.js`). `wealth_price_history` archives the v1 quote.
- Fixed deposits: `positions.js` writes a `FIXED_DEPOSIT` row in `wealth_positions` (v1) or a `fixed_deposit` account and its first balance (v2).
- Investments: `wealth_investment_assets` and `wealth_positions` (v1) beside `wealth_holdings` and `wealth_instruments` (v2).
- Account balance: `wealth_accounts.current_balance`, `balance_as_of`, `balance_status` copy the latest verified row of `wealth_account_balances` (`balances.js`: "a verified, newer bank balance also updates the legacy account columns"). The two even differ in precision: `numeric(18,2)` against `numeric(20,4)`. The new stack reads balances from `wealth_v_latest_balances` only. While the old app still runs on the same database (migration rule 4), the BSS keeps updating the copy exactly as the old code does; the columns are dropped after the cut-over.

**Rule for the new stack:** the BSS reads and writes **v2 only**. v1 tables are not given entities or APIs unless a screen still needs them for parity (`?model=v1` on the dashboard and the reconcile screen). They are removed after the cut-over, by migration, once nothing reads them.

## 6. Rules for every new query

- Starts with `WHERE user_id = CAST(? AS UUID)` and uses an index that leads with `user_id` (§2 lists the gaps).
- Lists are paged by a key the index sorts by (keyset, `occurred_on, id`), never `OFFSET` on a large table.
- No function on an indexed column in `WHERE` (`lower(email)` needs a matching expression index; dates are compared as dates).
- Writes that may repeat (agents, uploads, retries) use the table's natural key with `ON CONFLICT DO NOTHING` or a check, never a blind insert (§1 lists tables without one).
- Each module section in the plan names the index each of its list queries uses; a missing one is added by migration after the cut-over, with a plan (`EXPLAIN`) before and after.
