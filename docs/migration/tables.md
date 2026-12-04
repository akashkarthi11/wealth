# Tables

Generated from `information_schema` of the new Wealth database (read only) on 2026-11-26. **68 tables, 3 views.** Do not edit by hand: regenerate after a migration. The schema is frozen until the cut-over (design D-1, D7).

Keys: PK primary key, UQ unique, FK foreign key. Module = the module that owns writes to the table.

## Tables by module

| Module | Tables |
|---|---|
| customers | [`wealth_users`](#wealth_users) |
| admin | [`wealth_audit_log`](#wealth_audit_log), [`wealth_role_menus`](#wealth_role_menus), [`wealth_snapshots`](#wealth_snapshots) |
| accounts | [`wealth_account_balances`](#wealth_account_balances), [`wealth_account_split_balances`](#wealth_account_split_balances), [`wealth_account_split_moves`](#wealth_account_split_moves), [`wealth_account_splits`](#wealth_account_splits), [`wealth_account_subtypes`](#wealth_account_subtypes), [`wealth_accounts`](#wealth_accounts), [`wealth_data_version`](#wealth_data_version) |
| transactions | [`wealth_category_symbols`](#wealth_category_symbols), [`wealth_templates`](#wealth_templates), [`wealth_transactions`](#wealth_transactions) |
| investments | [`wealth_broker_ledger`](#wealth_broker_ledger), [`wealth_holdings`](#wealth_holdings), [`wealth_instrument_prices`](#wealth_instrument_prices), [`wealth_instruments`](#wealth_instruments), [`wealth_investment_assets`](#wealth_investment_assets), [`wealth_market_prices`](#wealth_market_prices), [`wealth_positions`](#wealth_positions), [`wealth_price_history`](#wealth_price_history) |
| interest | [`wealth_interest_ledger`](#wealth_interest_ledger), [`wealth_interest_links`](#wealth_interest_links), [`wealth_interest_products`](#wealth_interest_products), [`wealth_interest_rates`](#wealth_interest_rates), [`wealth_interest_statements`](#wealth_interest_statements) |
| obligations | [`wealth_payment_occurrences`](#wealth_payment_occurrences), [`wealth_planned_bills`](#wealth_planned_bills), [`wealth_recurring_obligations`](#wealth_recurring_obligations), [`wealth_subscriptions`](#wealth_subscriptions) |
| rewards | [`wealth_account_offers`](#wealth_account_offers), [`wealth_offer_uses`](#wealth_offer_uses), [`wealth_reward_balances`](#wealth_reward_balances), [`wealth_reward_events`](#wealth_reward_events), [`wealth_reward_programs`](#wealth_reward_programs) |
| people | [`wealth_bill_split_shares`](#wealth_bill_split_shares), [`wealth_bill_splits`](#wealth_bill_splits), [`wealth_lend_comments`](#wealth_lend_comments), [`wealth_lend_requests`](#wealth_lend_requests), [`wealth_people`](#wealth_people), [`wealth_person_aliases`](#wealth_person_aliases), [`wealth_person_entries`](#wealth_person_entries), [`wealth_person_rollups`](#wealth_person_rollups) |
| uploads | [`wealth_email_imports`](#wealth_email_imports), [`wealth_upload_screenshots`](#wealth_upload_screenshots) |
| quality | [`wealth_data_quality_acceptances`](#wealth_data_quality_acceptances), [`wealth_sync_issues`](#wealth_sync_issues) |
| jobs | [`wealth_job_queue`](#wealth_job_queue), [`wealth_job_runs`](#wealth_job_runs), [`wealth_scheduled_job_runs`](#wealth_scheduled_job_runs), [`wealth_scheduled_jobs`](#wealth_scheduled_jobs) |
| advisor | [`wealth_api_audit`](#wealth_api_audit), [`wealth_provider_api_keys`](#wealth_provider_api_keys), [`wealth_stock_advisor_agent_outputs`](#wealth_stock_advisor_agent_outputs), [`wealth_stock_advisor_bull_bear_cases`](#wealth_stock_advisor_bull_bear_cases), [`wealth_stock_advisor_data_collection_runs`](#wealth_stock_advisor_data_collection_runs), [`wealth_stock_advisor_data_sources`](#wealth_stock_advisor_data_sources), [`wealth_stock_advisor_evaluations`](#wealth_stock_advisor_evaluations), [`wealth_stock_advisor_messages`](#wealth_stock_advisor_messages), [`wealth_stock_advisor_predictions`](#wealth_stock_advisor_predictions), [`wealth_stock_advisor_reports`](#wealth_stock_advisor_reports), [`wealth_stock_advisor_research_sources`](#wealth_stock_advisor_research_sources), [`wealth_stock_advisor_run_jobs`](#wealth_stock_advisor_run_jobs), [`wealth_stock_advisor_runs`](#wealth_stock_advisor_runs), [`wealth_stock_advisor_schedule_runs`](#wealth_stock_advisor_schedule_runs), [`wealth_stock_advisor_settings`](#wealth_stock_advisor_settings) |
| system | [`wealth_schema_migrations`](#wealth_schema_migrations) |

**Views** (read only, not entities): `wealth_v_account_values`, `wealth_v_latest_balances`, `wealth_v_latest_prices`

## Module: customers

### wealth_users

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `email` | text | no |  | UQ |
| `password_hash` | text | no |  |  |
| `role` | text | no | `'user'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `session_version` | int4 | no | `1` |  |

Indexes:

- `wealth_users_email_key`: unique (email)
- `wealth_users_pkey`: unique (id)

## Module: admin

### wealth_audit_log

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | int8 | no | `nextval('wealth_audit_log_id_seq'::regclass)` | PK |
| `at` | timestamptz | no | `now()` |  |
| `actor` | text | no |  |  |
| `action` | text | no |  |  |
| `table_name` | text | no |  |  |
| `row_id` | text | yes |  |  |
| `before` | jsonb | yes |  |  |
| `after` | jsonb | yes |  |  |

Indexes:

- `wealth_audit_log_at_idx`: (at DESC)
- `wealth_audit_log_pkey`: unique (id)
- `wealth_audit_log_table_row_idx`: (table_name, row_id, at DESC)

### wealth_role_menus

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `role` | text | no |  | PK |
| `menus` | text[] | no |  |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `updated_by` | uuid | yes |  | FK (updated_by) → wealth_users(id) |

Indexes:

- `wealth_role_menus_pkey`: unique (role)

### wealth_snapshots

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK, UQ (user_id, id) |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, id), UQ (user_id, source_key) |
| `source_key` | text | no |  | UQ (user_id, source_key) |
| `source_name` | text | no |  |  |
| `snapshot_date` | date | no |  |  |
| `payload` | jsonb | no |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_snapshots_pkey`: unique (id)
- `wealth_snapshots_user_id_id_key`: unique (user_id, id)
- `wealth_snapshots_user_id_source_key_key`: unique (user_id, source_key)

## Module: accounts

### wealth_account_balances

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `account_id` | uuid | no |  | FK (account_id) → wealth_accounts(id), PK |
| `as_of` | timestamptz | no |  | PK |
| `balance` | numeric(20,4) | no |  |  |
| `status` | text | no | `'reported'::text` |  |
| `source_snapshot_id` | uuid | yes |  | FK (source_snapshot_id) → wealth_snapshots(id) |
| `note` | text | yes |  |  |
| `entered_by` | text | yes |  |  |
| `confirmed_at` | timestamptz | yes |  |  |
| `confirmed_by` | text | yes |  |  |
| `rejected_at` | timestamptz | yes |  |  |
| `rejected_by` | text | yes |  |  |
| `rejected_reason` | text | yes |  |  |

Indexes:

- `wealth_account_balances_pkey`: unique (account_id, as_of)

### wealth_account_split_balances

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `split_id` | uuid | no |  | FK (split_id) → wealth_account_splits(id), UQ (split_id, as_of) |
| `as_of` | timestamptz | no |  | UQ (split_id, as_of) |
| `balance` | numeric(18,2) | no |  |  |
| `status` | text | no |  |  |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_account_split_balances_pkey`: unique (id)
- `wealth_account_split_balances_point`: unique (split_id, as_of)

### wealth_account_split_moves

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `split_id` | uuid | no |  | FK (split_id) → wealth_account_splits(id) |
| `occurred_at` | timestamptz | no |  |  |
| `amount` | numeric(18,2) | no |  |  |
| `transaction_id` | uuid | yes |  | FK (transaction_id) → wealth_transactions(id) |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_account_split_moves_pkey`: unique (id)
- `wealth_account_split_moves_split_idx`: (split_id, occurred_at)
- `wealth_account_split_moves_tx_uniq`: unique (split_id, transaction_id) where (transaction_id IS NOT NULL)

### wealth_account_splits

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id) |
| `account_id` | uuid | no |  | FK (account_id) → wealth_accounts(id), UQ (account_id, split_key) |
| `split_key` | text | no |  | UQ (account_id, split_key) |
| `name` | text | no |  |  |
| `kind` | text | no | `'goal'::text` |  |
| `goal_amount` | numeric(18,2) | yes |  |  |
| `purpose` | text | yes |  |  |
| `sort_order` | int4 | no | `0` |  |
| `status` | text | no | `'active'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_account_splits_key`: unique (account_id, split_key)
- `wealth_account_splits_pkey`: unique (id)

### wealth_account_subtypes

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `code` | text | no |  | PK |
| `category` | text | no |  |  |
| `label` | text | no |  |  |
| `valuation` | text | no |  |  |
| `sort_order` | int4 | no | `0` |  |

Indexes:

- `wealth_account_subtypes_pkey`: unique (code)

### wealth_accounts

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK, UQ (user_id, id) |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, account_key), UQ (user_id, id) |
| `account_key` | text | no |  | UQ (user_id, account_key) |
| `bank_name` | text | no |  |  |
| `account_name` | text | no |  |  |
| `account_type` | text | no | `'savings'::text` |  |
| `masked_identifier` | text | yes |  |  |
| `currency` | bpchar(3) | no | `'INR'::bpchar` |  |
| `current_balance` | numeric(18,2) | yes |  |  |
| `balance_as_of` | timestamptz | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `balance_status` | text | no | `'unknown'::text` |  |
| `subtype_code` | text | yes |  | FK (subtype_code) → wealth_account_subtypes(code) |
| `status` | text | no | `'active'::text` |  |
| `fd_principal` | numeric(18,2) | yes |  |  |
| `fd_booked_on` | date | yes |  |  |
| `fd_maturity_on` | date | yes |  |  |
| `fd_payout` | text | yes |  |  |
| `fd_compounding` | text | yes |  |  |

Indexes:

- `wealth_accounts_pkey`: unique (id)
- `wealth_accounts_user_account_key`: unique (user_id, account_key)
- `wealth_accounts_user_bank_masked_uidx`: unique (user_id, bank_name, masked_identifier) where (masked_identifier IS NOT NULL)
- `wealth_accounts_user_id_id_key`: unique (user_id, id)
- `wealth_accounts_user_subtype_idx`: (user_id, subtype_code) where (status = 'active'::text)
- `wealth_accounts_user_type_idx`: (user_id, account_type)

### wealth_data_version

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | int4 | no |  | PK |
| `version` | int8 | no | `0` |  |
| `changed_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_data_version_pkey`: unique (id)

## Module: transactions

### wealth_category_symbols

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), PK |
| `category_key` | text | no |  | PK |
| `display_symbol` | text | no |  |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_category_symbols_pkey`: unique (user_id, category_key)

### wealth_templates

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, template_key) |
| `template_key` | text | no |  | UQ (user_id, template_key) |
| `version` | int4 | no | `1` |  |
| `config` | jsonb | no |  |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_templates_pkey`: unique (id)
- `wealth_templates_user_id_template_key_key`: unique (user_id, template_key)

### wealth_transactions

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, account_id) → wealth_accounts(user_id, id), FK (user_id, duplicate_of) → wealth_transactions(user_id, id) |
| `kind` | text | no |  |  |
| `category` | text | no |  |  |
| `description` | text | no | `''::text` |  |
| `amount` | numeric(16,2) | no |  |  |
| `account` | text | no | `''::text` |  |
| `occurred_on` | date | no |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `account_id` | uuid | yes |  |  |
| `external_ref` | text | yes |  |  |
| `duplicate_of` | uuid | yes |  |  |
| `duplicate_marked_at` | timestamptz | yes |  |  |
| `review_status` | text | yes | `'pending'::text` |  |
| `reviewed_at` | timestamptz | yes |  |  |
| `applied_balance_as_of` | timestamptz | yes |  |  |

Indexes:

- `wealth_transactions_account_id_idx`: (account_id)
- `wealth_transactions_duplicate_idx`: (duplicate_of) where (duplicate_of IS NOT NULL)
- `wealth_transactions_pending_idx`: (user_id, occurred_on DESC) where (review_status = 'pending'::text)
- `wealth_transactions_pkey`: unique (id)
- `wealth_transactions_user_external_ref_uq`: unique (user_id, external_ref) where (external_ref IS NOT NULL)
- `wealth_transactions_user_id_id_key`: unique (user_id, id)
- `wealth_tx_user_date`: (user_id, occurred_on DESC)

## Module: investments

### wealth_broker_ledger

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `account_id` | uuid | yes |  | FK (account_id) → wealth_accounts(id) |
| `broker` | text | no |  | UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `ledger` | text | no |  | UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `entry_date` | date | no |  | UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `entry_type` | text | no |  | UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `kind` | text | no |  |  |
| `segment` | text | yes |  |  |
| `voucher` | text | no |  | UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `debit` | numeric(18,2) | no | `0` | UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `credit` | numeric(18,2) | no | `0` | UQ (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit) |
| `running_balance` | numeric(18,2) | yes |  |  |
| `matched_transaction_id` | uuid | yes |  | FK (matched_transaction_id) → wealth_transactions(id) |
| `source` | text | no |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_broker_ledger_entry_key`: unique (user_id, broker, ledger, voucher, entry_type, entry_date, debit, credit)
- `wealth_broker_ledger_matched`: (matched_transaction_id) where (matched_transaction_id IS NOT NULL)
- `wealth_broker_ledger_pkey`: unique (id)
- `wealth_broker_ledger_user_date`: (user_id, broker, ledger, entry_date)

### wealth_holdings

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `account_id` | uuid | no |  | FK (account_id) → wealth_accounts(id), PK |
| `instrument_id` | uuid | no |  | FK (instrument_id) → wealth_instruments(id), PK |
| `quantity` | numeric(24,8) | no |  |  |
| `invested_value` | numeric(20,4) | yes |  |  |
| `as_of` | timestamptz | no |  |  |
| `source_snapshot_id` | uuid | yes |  | FK (source_snapshot_id) → wealth_snapshots(id) |
| `status` | text | no | `'active'::text` |  |
| `closed_at` | timestamptz | yes |  |  |
| `legacy_position_id` | uuid | yes |  | FK (legacy_position_id) → wealth_positions(id) |

Indexes:

- `wealth_holdings_instrument_idx`: (instrument_id)
- `wealth_holdings_legacy_position_idx`: (legacy_position_id)
- `wealth_holdings_pkey`: unique (account_id, instrument_id)

### wealth_instrument_prices

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `instrument_id` | uuid | no |  | FK (instrument_id) → wealth_instruments(id), PK |
| `as_of` | timestamptz | no |  | PK |
| `source` | text | no |  | PK |
| `price` | numeric(24,10) | no |  |  |
| `fx_to_inr` | numeric(12,6) | yes |  |  |
| `fetched_at` | timestamptz | no | `now()` |  |
| `rejected_at` | timestamptz | yes |  |  |
| `rejected_by` | text | yes |  |  |
| `rejected_reason` | text | yes |  |  |

Indexes:

- `wealth_instrument_prices_pkey`: unique (instrument_id, as_of, source)

### wealth_instruments

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `asset_class` | text | no |  | UQ (asset_class, symbol) |
| `symbol` | text | no |  | UQ (asset_class, symbol) |
| `name` | text | no |  |  |
| `currency` | bpchar(3) | no |  |  |
| `unit` | text | no |  |  |
| `price_source` | text | yes |  |  |
| `price_source_symbol` | text | yes |  |  |
| `price_hold_reason` | text | yes |  |  |

Indexes:

- `wealth_instruments_asset_class_symbol_key`: unique (asset_class, symbol)
- `wealth_instruments_pkey`: unique (id)

### wealth_investment_assets

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK, UQ (user_id, id) |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, position_id) → wealth_positions(user_id, id), UQ (user_id, id) |
| `position_id` | uuid | yes |  | UQ |
| `asset_class` | text | no |  |  |
| `symbol` | text | yes |  |  |
| `display_name` | text | no |  |  |
| `quantity_unit` | text | no |  |  |
| `price_currency` | bpchar(3) | no |  |  |
| `price_source` | text | yes |  |  |
| `price_source_symbol` | text | yes |  |  |
| `pricing_status` | text | no | `'pending'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_investment_assets_history_symbol_uidx`: unique (user_id, symbol) where (position_id IS NULL)
- `wealth_investment_assets_pkey`: unique (id)
- `wealth_investment_assets_position_id_key`: unique (position_id)
- `wealth_investment_assets_user_class_idx`: (user_id, asset_class)
- `wealth_investment_assets_user_id_id_key`: unique (user_id, id)

### wealth_market_prices

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `asset_id` | uuid | no |  | UQ |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, asset_id) → wealth_investment_assets(user_id, id) |
| `unit_price` | numeric(24,10) | no |  |  |
| `currency` | bpchar(3) | no |  |  |
| `source` | text | no |  |  |
| `source_timestamp` | timestamptz | yes |  |  |
| `fetched_at` | timestamptz | no | `now()` |  |
| `status` | text | no | `'fresh'::text` |  |
| `metadata` | jsonb | no | `'{}'::jsonb` |  |

Indexes:

- `wealth_market_prices_asset_id_key`: unique (asset_id)
- `wealth_market_prices_pkey`: unique (id)

### wealth_positions

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK, UQ (user_id, id) |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, source_snapshot_id) → wealth_snapshots(user_id, id), UQ (user_id, id) |
| `category` | text | no |  |  |
| `institution_name` | text | yes |  |  |
| `platform_name` | text | yes |  |  |
| `record_type` | text | no |  |  |
| `name` | text | no |  |  |
| `ticker` | text | yes |  |  |
| `currency` | bpchar(3) | no | `'INR'::bpchar` |  |
| `quantity` | numeric(24,8) | yes |  |  |
| `current_value` | numeric(20,4) | yes |  |  |
| `invested_value` | numeric(20,4) | yes |  |  |
| `balance_as_of` | timestamptz | yes |  |  |
| `source_snapshot_id` | uuid | yes |  |  |
| `source_key` | text | yes |  |  |
| `metadata` | jsonb | no | `'{}'::jsonb` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_positions_active_holding_uq`: unique (user_id, category, record_type, COALESCE(platform_name, ''::text), lower(COALESCE(ticker, name))) where (record_type !~~ '%\_ARCHIVED'::text)
- `wealth_positions_pkey`: unique (id)
- `wealth_positions_source_unique_idx`: unique (user_id, source_snapshot_id, record_type, name)
- `wealth_positions_user_asof_idx`: (user_id, balance_as_of DESC)
- `wealth_positions_user_category_idx`: (user_id, category, record_type)
- `wealth_positions_user_id_id_key`: unique (user_id, id)

### wealth_price_history

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | int8 | no | `nextval('wealth_price_history_id_seq'::regclass)` | PK |
| `asset_id` | uuid | no |  |  |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, asset_id) → wealth_investment_assets(user_id, id) |
| `unit_price` | numeric(24,10) | no |  |  |
| `currency` | bpchar(3) | no |  |  |
| `source` | text | no |  |  |
| `source_timestamp` | timestamptz | yes |  |  |
| `recorded_at` | timestamptz | no | `now()` |  |
| `metadata` | jsonb | no | `'{}'::jsonb` |  |

Indexes:

- `wealth_price_history_asset_time_idx`: (asset_id, recorded_at DESC)
- `wealth_price_history_pkey`: unique (id)
- `wealth_price_history_source_time_idx`: (user_id, source_timestamp DESC)

## Module: interest

### wealth_interest_ledger

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, account_id) → wealth_accounts(user_id, id), FK (user_id, transaction_id) → wealth_transactions(user_id, id), UQ (user_id, provider, product_key, account_key, partition_key, accrual_date, revision) |
| `provider` | text | no |  | UQ (user_id, provider, product_key, account_key, partition_key, accrual_date, revision) |
| `product_key` | text | no |  | UQ (user_id, provider, product_key, account_key, partition_key, accrual_date, revision) |
| `account_key` | text | no |  | UQ (user_id, provider, product_key, account_key, partition_key, accrual_date, revision) |
| `partition_key` | text | no | `'main'::text` | UQ (user_id, provider, product_key, account_key, partition_key, accrual_date, revision) |
| `accrual_date` | date | no |  | UQ (user_id, provider, product_key, account_key, partition_key, accrual_date, revision) |
| `principal` | numeric(24,8) | no |  |  |
| `annual_rate` | numeric(12,8) | no |  |  |
| `day_count` | int4 | no |  |  |
| `interest_amount` | numeric(24,8) | no |  |  |
| `entry_type` | text | no |  |  |
| `revision` | int4 | no | `1` | UQ (user_id, provider, product_key, account_key, partition_key, accrual_date, revision) |
| `supersedes_id` | uuid | yes |  | FK (supersedes_id) → wealth_interest_ledger(id) |
| `source_rate_id` | uuid | yes |  | FK (source_rate_id) → wealth_interest_rates(id) |
| `source_url` | text | no |  |  |
| `calculation_status` | text | no | `'estimated'::text` |  |
| `transaction_id` | uuid | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `notes` | text | no | `''::text` |  |
| `product_id` | uuid | yes |  | FK (product_id) → wealth_interest_products(id) |
| `account_id` | uuid | yes |  |  |

Indexes:

- `wealth_interest_ledger_account_idx`: (user_id, account_key, partition_key, accrual_date DESC)
- `wealth_interest_ledger_date_idx`: (user_id, accrual_date DESC)
- `wealth_interest_ledger_pkey`: unique (id)
- `wealth_interest_ledger_product_idx`: (product_id, accrual_date DESC)
- `wealth_interest_ledger_user_id_provider_product_key_account_key`: unique (user_id, provider, product_key, account_key, partition_key, accrual_date, revision)

### wealth_interest_links

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `account_id` | uuid | no |  | FK (account_id) → wealth_accounts(id), PK |
| `product_id` | uuid | no |  | FK (product_id) → wealth_interest_products(id), PK |
| `partition_key` | text | no | `'main'::text` | PK |
| `created_at` | timestamptz | no | `now()` |  |
| `credit_frequency` | text | yes |  |  |
| `credit_anchor` | date | yes |  |  |
| `balance_max_age_days` | int2 | yes |  |  |
| `paused` | bool | no | `false` |  |
| `record_mode` | text | yes |  |  |
| `payout_account_id` | uuid | yes |  | FK (payout_account_id) → wealth_accounts(id) |

Indexes:

- `wealth_interest_links_pkey`: unique (account_id, product_id, partition_key)
- `wealth_interest_links_product_idx`: (product_id)

### wealth_interest_products

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `product_key` | text | no |  | UQ |
| `provider` | text | no |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `credit_frequency` | text | yes |  |  |
| `user_id` | uuid | yes |  | FK (user_id) → wealth_users(id) |

Indexes:

- `wealth_interest_products_pkey`: unique (id)
- `wealth_interest_products_product_key_key`: unique (product_key)
- `wealth_interest_products_user_idx`: (user_id) where (user_id IS NOT NULL)

### wealth_interest_rates

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `provider` | text | no |  |  |
| `product_key` | text | no |  |  |
| `annual_rate` | numeric(12,8) | no |  |  |
| `effective_from` | date | no |  |  |
| `effective_to` | date | yes |  |  |
| `source_url` | text | no |  |  |
| `source_checked_at` | timestamptz | no | `now()` |  |
| `recorded_at` | timestamptz | no | `now()` |  |
| `recorded_by` | text | no | `'system'::text` |  |
| `notes` | text | no | `''::text` |  |
| `product_id` | uuid | yes |  | FK (product_id) → wealth_interest_products(id) |
| `evidence` | text | yes |  |  |

Indexes:

- `wealth_interest_rates_period_uq`: unique (provider, product_key, effective_from)
- `wealth_interest_rates_pkey`: unique (id)
- `wealth_interest_rates_product_idx`: (product_id, effective_from DESC)

### wealth_interest_statements

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, provider, product_key, period_start, period_end, statement_label) |
| `provider` | text | no |  | UQ (user_id, provider, product_key, period_start, period_end, statement_label) |
| `product_key` | text | no |  | UQ (user_id, provider, product_key, period_start, period_end, statement_label) |
| `period_start` | date | no |  | UQ (user_id, provider, product_key, period_start, period_end, statement_label) |
| `period_end` | date | no |  | UQ (user_id, provider, product_key, period_start, period_end, statement_label) |
| `statement_total` | numeric(18,2) | no |  |  |
| `currency` | bpchar(3) | no | `'INR'::bpchar` |  |
| `statement_label` | text | no |  | UQ (user_id, provider, product_key, period_start, period_end, statement_label) |
| `daily_breakdown` | jsonb | no | `'[]'::jsonb` |  |
| `source_type` | text | no | `'user_screenshot'::text` |  |
| `source_files` | jsonb | no | `'[]'::jsonb` |  |
| `captured_at` | timestamptz | no | `now()` |  |
| `notes` | text | no | `''::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `product_id` | uuid | yes |  | FK (product_id) → wealth_interest_products(id) |

Indexes:

- `wealth_interest_statements_pkey`: unique (id)
- `wealth_interest_statements_product_idx`: (product_id)
- `wealth_interest_statements_user_id_provider_product_key_per_key`: unique (user_id, provider, product_key, period_start, period_end, statement_label)

## Module: obligations

### wealth_payment_occurrences

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, obligation_id) → wealth_recurring_obligations(user_id, id), FK (user_id, planned_bill_id) → wealth_planned_bills(user_id, id), FK (user_id, transaction_id) → wealth_transactions(user_id, id) |
| `obligation_id` | uuid | no |  | UQ (obligation_id, due_date) |
| `due_date` | date | no |  | UQ (obligation_id, due_date) |
| `expected_amount` | numeric(18,2) | no |  |  |
| `actual_amount` | numeric(18,2) | yes |  |  |
| `status` | text | no | `'planned'::text` |  |
| `transaction_id` | uuid | yes |  |  |
| `source_record_id` | uuid | yes |  |  |
| `paid_at` | timestamptz | yes |  |  |
| `notes` | text | no | `''::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `planned_bill_id` | uuid | yes |  |  |

Indexes:

- `wealth_payment_occurrences_bill_uq`: unique (planned_bill_id) where (planned_bill_id IS NOT NULL)
- `wealth_payment_occurrences_due_uq`: unique (obligation_id, due_date)
- `wealth_payment_occurrences_pkey`: unique (id)
- `wealth_payment_occurrences_user_due_idx`: (user_id, status, due_date)

### wealth_planned_bills

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK, UQ (user_id, id) |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, account_id) → wealth_accounts(user_id, id), FK (user_id, obligation_id) → wealth_recurring_obligations(user_id, id), UQ (user_id, id), UQ (user_id, title, due_date) |
| `title` | text | no |  | UQ (user_id, title, due_date) |
| `amount` | numeric(14,2) | no |  |  |
| `due_date` | date | no |  | UQ (user_id, title, due_date) |
| `category` | text | no | `'Insurance'::text` |  |
| `account_id` | uuid | yes |  |  |
| `payee` | text | yes |  |  |
| `reference_masked` | text | yes |  |  |
| `recurrence` | text | no | `'one_time'::text` |  |
| `status` | text | no | `'planned'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `bill_key` | text | yes |  |  |
| `obligation_id` | uuid | yes |  |  |

Indexes:

- `wealth_planned_bills_obligation_idx`: (obligation_id)
- `wealth_planned_bills_pkey`: unique (id)
- `wealth_planned_bills_user_bill_due_uq`: unique (user_id, bill_key, due_date)
- `wealth_planned_bills_user_id_id_key`: unique (user_id, id)
- `wealth_planned_bills_user_id_title_due_date_key`: unique (user_id, title, due_date)

### wealth_recurring_obligations

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK, UQ (user_id, id) |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, account_id) → wealth_accounts(user_id, id), FK (user_id, mandate_id) → wealth_subscriptions(user_id, id), UQ (user_id, id), UQ (user_id, obligation_key) |
| `obligation_key` | text | no |  | UQ (user_id, obligation_key) |
| `title` | text | no |  |  |
| `obligation_type` | text | no | `'other'::text` |  |
| `expected_amount` | numeric(18,2) | yes |  |  |
| `amount_type` | text | no | `'fixed'::text` |  |
| `frequency` | text | no | `'one_time'::text` |  |
| `start_date` | date | yes |  |  |
| `next_due_date` | date | yes |  |  |
| `end_date` | date | yes |  |  |
| `account_id` | uuid | yes |  |  |
| `mandate_id` | uuid | yes |  |  |
| `source_type` | text | no | `'manual'::text` |  |
| `source_record_id` | uuid | yes |  |  |
| `status` | text | no | `'active'::text` |  |
| `notes` | text | no | `''::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_recurring_obligations_pkey`: unique (id)
- `wealth_recurring_obligations_source_uq`: unique (source_type, source_record_id) where (source_record_id IS NOT NULL)
- `wealth_recurring_obligations_user_due_idx`: (user_id, status, next_due_date)
- `wealth_recurring_obligations_user_id_id_key`: unique (user_id, id)
- `wealth_recurring_obligations_user_key_uq`: unique (user_id, obligation_key)

### wealth_subscriptions

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK, UQ (user_id, id) |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), FK (user_id, obligation_id) → wealth_recurring_obligations(user_id, id), FK (user_id, source_account_id) → wealth_accounts(user_id, id), UQ (user_id, id), UQ (user_id, provider_key, mandate_key) |
| `provider_key` | text | no |  | UQ (user_id, provider_key, mandate_key) |
| `provider_name` | text | no |  |  |
| `mandate_key` | text | no |  | UQ (user_id, provider_key, mandate_key) |
| `amount` | numeric(14,2) | yes |  |  |
| `amount_type` | text | no | `'fixed'::text` |  |
| `frequency` | text | no | `'as_presented'::text` |  |
| `source_account_id` | uuid | yes |  |  |
| `merchant_id` | text | yes |  |  |
| `status` | text | no | `'active'::text` |  |
| `next_due_date` | date | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `obligation_id` | uuid | yes |  |  |

Indexes:

- `wealth_subscriptions_pkey`: unique (id)
- `wealth_subscriptions_user_id_id_key`: unique (user_id, id)
- `wealth_subscriptions_user_id_provider_key_mandate_key_key`: unique (user_id, provider_key, mandate_key)
- `wealth_subscriptions_user_mandate_uq`: unique (user_id, mandate_key) where (mandate_key IS NOT NULL)
- `wealth_subscriptions_user_provider_uq`: unique (user_id, provider_key)

## Module: rewards

### wealth_account_offers

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id) |
| `account_id` | uuid | no |  | FK (account_id) → wealth_accounts(id) |
| `title` | text | no |  |  |
| `merchants` | text[] | no | `'{}'::text[]` |  |
| `payment_mode` | text | no | `'any'::text` |  |
| `weekdays` | int2[] | no | `'{}'::smallint[]` |  |
| `coupon_code` | text | yes |  |  |
| `benefit_type` | text | no |  |  |
| `benefit_value` | numeric(12,2) | no |  |  |
| `max_benefit` | numeric(12,2) | yes |  |  |
| `min_spend` | numeric(14,2) | yes |  |  |
| `reward_unit` | text | no | `'cashback'::text` |  |
| `frequency` | text | no | `'unlimited'::text` |  |
| `max_uses` | int4 | yes |  |  |
| `period` | text | no | `'none'::text` |  |
| `cycle_day` | int2 | yes |  |  |
| `period_max_uses` | int4 | yes |  |  |
| `period_max_benefit` | numeric(12,2) | yes |  |  |
| `valid_from` | date | yes |  |  |
| `valid_to` | date | yes |  |  |
| `active` | bool | no | `true` |  |
| `verify_status` | text | no | `'to_verify'::text` |  |
| `source_url` | text | yes |  |  |
| `notes` | text | yes |  |  |
| `last_checked_on` | date | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `max_spend` | numeric(14,2) | yes |  |  |
| `block_amount` | numeric(12,2) | yes |  |  |
| `program_id` | uuid | yes |  | FK (program_id) → wealth_reward_programs(id) |
| `apply_mode` | text | no | `'auto'::text` |  |
| `exclusive_group` | text | yes |  |  |
| `preset` | text | yes |  |  |
| `receive_account_id` | uuid | yes |  | FK (receive_account_id) → wealth_accounts(id) |
| `credit_timing` | text | no | `'now'::text` |  |

Indexes:

- `wealth_account_offers_pkey`: unique (id)
- `wealth_account_offers_program_idx`: (program_id) where (program_id IS NOT NULL)
- `wealth_account_offers_user_idx`: (user_id, account_id)

### wealth_offer_uses

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id) |
| `offer_id` | uuid | yes |  | FK (offer_id) → wealth_account_offers(id) |
| `transaction_id` | uuid | yes |  | FK (transaction_id) → wealth_transactions(id) |
| `used_on` | date | no |  |  |
| `benefit` | numeric(12,2) | no |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `title` | text | yes |  |  |
| `kind` | text | no | `'cashback'::text` |  |
| `units` | numeric(18,2) | yes |  |  |
| `program_id` | uuid | yes |  | FK (program_id) → wealth_reward_programs(id) |
| `percent` | numeric(8,4) | yes |  |  |
| `status` | text | no | `'expected'::text` |  |
| `credited_transaction_id` | uuid | yes |  | FK (credited_transaction_id) → wealth_transactions(id) |
| `credited_on` | date | yes |  |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `receive_account_id` | uuid | yes |  | FK (receive_account_id) → wealth_accounts(id) |

Indexes:

- `wealth_offer_uses_credit_uq`: unique (credited_transaction_id) where (credited_transaction_id IS NOT NULL)
- `wealth_offer_uses_offer_idx`: (offer_id, used_on)
- `wealth_offer_uses_pkey`: unique (id)
- `wealth_offer_uses_program_idx`: (program_id, used_on) where (program_id IS NOT NULL)
- `wealth_offer_uses_tx_idx`: (transaction_id) where (transaction_id IS NOT NULL)
- `wealth_offer_uses_tx_uq`: unique (offer_id, transaction_id) where (transaction_id IS NOT NULL)
- `wealth_offer_uses_user_status_idx`: (user_id, status, used_on DESC)

### wealth_reward_balances

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `program_id` | uuid | no |  | FK (program_id) → wealth_reward_programs(id), UQ (program_id, as_of) |
| `as_of` | timestamptz | no |  | UQ (program_id, as_of) |
| `units` | numeric(18,2) | no |  |  |
| `status` | text | no |  |  |
| `expires_on` | date | yes |  |  |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_reward_balances_pkey`: unique (id)
- `wealth_reward_balances_point`: unique (program_id, as_of)

### wealth_reward_events

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `program_id` | uuid | no |  | FK (program_id) → wealth_reward_programs(id) |
| `occurred_on` | date | no |  |  |
| `kind` | text | no |  |  |
| `units` | numeric(18,2) | no |  |  |
| `inr_value` | numeric(18,2) | yes |  |  |
| `transaction_id` | uuid | yes |  | FK (transaction_id) → wealth_transactions(id) |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_reward_events_pkey`: unique (id)
- `wealth_reward_events_program_idx`: (program_id, occurred_on DESC)

### wealth_reward_programs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, program_key) |
| `program_key` | text | no |  | UQ (user_id, program_key) |
| `provider` | text | no |  |  |
| `name` | text | no |  |  |
| `unit` | text | no |  |  |
| `account_id` | uuid | yes |  | FK (account_id) → wealth_accounts(id) |
| `inr_per_unit` | numeric(18,6) | yes |  |  |
| `rate_source` | text | yes |  |  |
| `rate_as_of` | date | yes |  |  |
| `min_redeem` | numeric(18,2) | yes |  |  |
| `redeem_note` | text | yes |  |  |
| `expiry_note` | text | yes |  |  |
| `cash_match` | text | yes |  |  |
| `status` | text | no | `'active'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `scheme` | jsonb | yes |  |  |
| `cash_any_account` | bool | no | `false` |  |

Indexes:

- `wealth_reward_programs_key`: unique (user_id, program_key)
- `wealth_reward_programs_pkey`: unique (id)

## Module: people

### wealth_bill_split_shares

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `split_id` | uuid | no |  | FK (split_id) → wealth_bill_splits(id) |
| `person_id` | uuid | yes |  | FK (person_id) → wealth_people(id) |
| `base` | numeric(18,2) | no |  |  |
| `tax` | numeric(18,2) | no | `0` |  |
| `amount` | numeric(18,2) | no |  |  |
| `rollup_id` | uuid | yes |  | FK (rollup_id) → wealth_person_rollups(id) |
| `status` | text | no | `'active'::text` |  |
| `status_at` | timestamptz | yes |  |  |

Indexes:

- `wealth_bill_split_shares_me_uniq`: unique (split_id) where (person_id IS NULL)
- `wealth_bill_split_shares_person_idx`: (person_id)
- `wealth_bill_split_shares_person_uniq`: unique (split_id, person_id) where (person_id IS NOT NULL)
- `wealth_bill_split_shares_pkey`: unique (id)

### wealth_bill_splits

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id) |
| `transaction_id` | uuid | yes |  | FK (transaction_id) → wealth_transactions(id) |
| `title` | text | no |  |  |
| `occurred_on` | date | no |  |  |
| `total` | numeric(18,2) | no |  |  |
| `tax` | numeric(18,2) | no | `0` |  |
| `mode` | text | no |  |  |
| `status` | text | no | `'active'::text` |  |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_bill_splits_pkey`: unique (id)
- `wealth_bill_splits_tx_uniq`: unique (transaction_id) where ((transaction_id IS NOT NULL) AND (status = 'active'::text))
- `wealth_bill_splits_user_idx`: (user_id, occurred_on)

### wealth_lend_comments

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `person_id` | uuid | no |  | FK (person_id) → wealth_people(id) |
| `entry_id` | uuid | yes |  | FK (entry_id) → wealth_person_entries(id) |
| `share_id` | uuid | yes |  | FK (share_id) → wealth_bill_split_shares(id) |
| `author` | text | no |  |  |
| `body` | text | no |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_lend_comments_entry_idx`: (entry_id) where (entry_id IS NOT NULL)
- `wealth_lend_comments_person_idx`: (person_id, created_at)
- `wealth_lend_comments_pkey`: unique (id)
- `wealth_lend_comments_share_idx`: (share_id) where (share_id IS NOT NULL)

### wealth_lend_requests

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `person_id` | uuid | no |  | FK (person_id) → wealth_people(id) |
| `amount` | numeric(18,2) | no |  |  |
| `paid_on` | date | no |  |  |
| `method` | text | no | `'upi'::text` |  |
| `note` | text | yes |  |  |
| `status` | text | no | `'pending'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `decided_at` | timestamptz | yes |  |  |
| `accepted_amount` | numeric(18,2) | yes |  |  |
| `account_id` | uuid | yes |  | FK (account_id) → wealth_accounts(id) |
| `transaction_id` | uuid | yes |  | FK (transaction_id) → wealth_transactions(id) |
| `balance_added` | bool | no | `false` |  |
| `closed_lend` | bool | no | `false` |  |

Indexes:

- `wealth_lend_requests_person_idx`: (person_id, status, created_at)
- `wealth_lend_requests_pkey`: unique (id)

### wealth_people

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id) |
| `name` | text | no |  |  |
| `kind` | text | no | `'personal'::text` |  |
| `due_on` | date | yes |  |  |
| `annual_rate` | numeric(9,6) | yes |  |  |
| `status` | text | no | `'open'::text` |  |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `share_token_hash` | text | yes |  |  |
| `share_created_at` | timestamptz | yes |  |  |
| `hidden` | bool | no | `false` |  |

Indexes:

- `wealth_people_name_uniq`: unique (user_id, lower(name))
- `wealth_people_pkey`: unique (id)
- `wealth_people_share_uniq`: unique (share_token_hash) where (share_token_hash IS NOT NULL)

### wealth_person_aliases

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, alias_key) |
| `person_id` | uuid | no |  | FK (person_id) → wealth_people(id) |
| `alias` | text | no |  |  |
| `alias_key` | text | no |  | UQ (user_id, alias_key) |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_person_aliases_key`: unique (user_id, alias_key)
- `wealth_person_aliases_person_idx`: (person_id)
- `wealth_person_aliases_pkey`: unique (id)

### wealth_person_entries

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `person_id` | uuid | no |  | FK (person_id) → wealth_people(id) |
| `direction` | text | no |  |  |
| `amount` | numeric(18,2) | no |  |  |
| `occurred_on` | date | no |  |  |
| `transaction_id` | uuid | yes |  | FK (transaction_id) → wealth_transactions(id) |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `split_id` | uuid | yes |  | FK (split_id) → wealth_bill_splits(id) |
| `rollup_id` | uuid | yes |  | FK (rollup_id) → wealth_person_rollups(id) |
| `rollup_ref` | uuid | yes |  | FK (rollup_ref) → wealth_person_rollups(id) |
| `status` | text | no | `'active'::text` |  |
| `status_at` | timestamptz | yes |  |  |

Indexes:

- `wealth_person_entries_person_idx`: (person_id, occurred_on)
- `wealth_person_entries_pkey`: unique (id)
- `wealth_person_entries_share_paid_live_uniq`: unique (person_id, split_id) where ((split_id IS NOT NULL) AND (status <> 'removed'::text))
- `wealth_person_entries_tx_live_uniq`: unique (transaction_id) where ((transaction_id IS NOT NULL) AND (status <> 'removed'::text))

### wealth_person_rollups

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `person_id` | uuid | no |  | FK (person_id) → wealth_people(id) |
| `closed_on` | date | no |  |  |
| `total_owed` | numeric(18,2) | no |  |  |
| `already_back` | numeric(18,2) | no | `0` |  |
| `new_amount` | numeric(18,2) | no |  |  |
| `closed_items` | int4 | no | `0` |  |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_person_rollups_person_idx`: (person_id, closed_on)
- `wealth_person_rollups_pkey`: unique (id)

## Module: uploads

### wealth_email_imports

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id, transaction_id) → wealth_transactions(user_id, id), UQ (user_id, provider, message_id) |
| `provider` | text | no | `'gmail'::text` | UQ (user_id, provider, message_id) |
| `message_id` | text | no |  | UQ (user_id, provider, message_id) |
| `transaction_id` | uuid | yes |  |  |
| `import_status` | text | no | `'imported'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_email_imports_pkey`: unique (id)
- `wealth_email_imports_user_id_provider_message_id_key`: unique (user_id, provider, message_id)

### wealth_upload_screenshots

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id) |
| `file_name` | text | no |  |  |
| `mime_type` | text | no |  |  |
| `size_bytes` | int4 | no |  |  |
| `fingerprint` | text | no |  |  |
| `image` | bytea | yes |  |  |
| `status` | text | no | `'new'::text` |  |
| `found` | int4 | yes |  |  |
| `note` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `read_at` | timestamptz | yes |  |  |

Indexes:

- `wealth_upload_screenshots_fp_uq`: unique (user_id, fingerprint) where (status <> 'removed'::text)
- `wealth_upload_screenshots_pkey`: unique (id)
- `wealth_upload_screenshots_user_idx`: (user_id, created_at DESC)

## Module: quality

### wealth_data_quality_acceptances

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), PK |
| `issue_id` | text | no |  | PK |
| `reason` | text | no |  |  |
| `accepted_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_data_quality_acceptances_pkey`: unique (user_id, issue_id)

### wealth_sync_issues

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | int8 | no | `nextval('wealth_sync_issues_id_seq'::regclass)` | PK |
| `occurred_at` | timestamptz | no | `now()` |  |
| `source_table` | text | no |  |  |
| `source_id` | text | yes |  |  |
| `message` | text | no |  |  |

Indexes:

- `wealth_sync_issues_pkey`: unique (id)
- `wealth_sync_issues_time_idx`: (occurred_at DESC)

## Module: jobs

### wealth_job_queue

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `job_id` | uuid | yes |  | FK (job_id) → wealth_scheduled_jobs(id) |
| `job_run_id` | uuid | yes |  | FK (job_run_id) → wealth_scheduled_job_runs(id) |
| `handler_key` | text | no |  |  |
| `task` | text | no | `'run'::text` |  |
| `payload` | jsonb | no | `'{}'::jsonb` |  |
| `priority` | int4 | no | `50` |  |
| `min_budget_ms` | int4 | no | `8000` |  |
| `status` | text | no | `'pending'::text` |  |
| `attempts` | int4 | no | `0` |  |
| `max_attempts` | int4 | no | `2` |  |
| `available_at` | timestamptz | no | `now()` |  |
| `locked_until` | timestamptz | yes |  |  |
| `started_at` | timestamptz | yes |  |  |
| `finished_at` | timestamptz | yes |  |  |
| `result` | jsonb | no | `'{}'::jsonb` |  |
| `error` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_job_queue_job_idx`: (job_id) where (status = ANY (ARRAY['pending'::text, 'running'::text]))
- `wealth_job_queue_open_idx`: (priority, created_at) where (status = ANY (ARRAY['pending'::text, 'running'::text]))
- `wealth_job_queue_pkey`: unique (id)
- `wealth_job_queue_run_idx`: (job_run_id)

### wealth_job_runs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | int8 | no | `nextval('wealth_job_runs_id_seq'::regclass)` | PK |
| `job` | text | no |  |  |
| `started_at` | timestamptz | no | `now()` |  |
| `finished_at` | timestamptz | yes |  |  |
| `status` | text | no | `'running'::text` |  |
| `summary` | jsonb | no | `'{}'::jsonb` |  |

Indexes:

- `wealth_job_runs_job_time_idx`: (job, started_at DESC)
- `wealth_job_runs_pkey`: unique (id)

### wealth_scheduled_job_runs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `job_id` | uuid | no |  | FK (job_id) → wealth_scheduled_jobs(id) |
| `trigger_type` | text | no |  |  |
| `status` | text | no | `'running'::text` |  |
| `started_at` | timestamptz | no | `now()` |  |
| `finished_at` | timestamptz | yes |  |  |
| `http_status` | int4 | yes |  |  |
| `result` | jsonb | no | `'{}'::jsonb` |  |
| `error` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_scheduled_job_runs_pkey`: unique (id)
- `wealth_scheduled_job_runs_recent_idx`: (job_id, created_at DESC)

### wealth_scheduled_jobs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `job_key` | text | no |  | UQ |
| `name` | text | no |  |  |
| `description` | text | no | `''::text` |  |
| `handler_key` | text | no |  | UQ |
| `enabled` | bool | no | `true` |  |
| `schedule_time` | time | no |  |  |
| `schedule_frequency` | text | no | `'daily'::text` |  |
| `timezone` | text | no | `'Asia/Kolkata'::text` |  |
| `next_run_at` | timestamptz | yes |  |  |
| `last_run_at` | timestamptz | yes |  |  |
| `last_status` | text | no | `'not_run'::text` |  |
| `last_error` | text | yes |  |  |
| `locked_until` | timestamptz | yes |  |  |
| `lock_token` | uuid | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_scheduled_jobs_due_idx`: (next_run_at) where (enabled = true)
- `wealth_scheduled_jobs_handler_key_key`: unique (handler_key)
- `wealth_scheduled_jobs_job_key_key`: unique (job_key)
- `wealth_scheduled_jobs_pkey`: unique (id)

## Module: advisor

### wealth_api_audit

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `provider` | text | no |  |  |
| `endpoint` | text | no |  |  |
| `ticker` | text | yes |  |  |
| `http_status` | int4 | yes |  |  |
| `ok` | bool | no | `false` |  |
| `duration_ms` | int4 | yes |  |  |
| `bytes` | int4 | yes |  |  |
| `response_keys` | text[] | no | `'{}'::text[]` |  |
| `data_keys` | text[] | no | `'{}'::text[]` |  |
| `section_counts` | jsonb | no | `'{}'::jsonb` |  |
| `sample` | jsonb | no | `'{}'::jsonb` |  |
| `usable` | bool | yes |  |  |
| `error` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_api_audit_pkey`: unique (id)
- `wealth_api_audit_recent_idx`: (provider, created_at DESC)
- `wealth_api_audit_ticker_idx`: (upper(ticker), created_at DESC)

### wealth_provider_api_keys

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, provider, key_fingerprint) |
| `provider` | text | no |  | UQ (user_id, provider, key_fingerprint) |
| `label` | text | no | `'API key'::text` |  |
| `encrypted_key` | text | no |  |  |
| `key_iv` | text | no |  |  |
| `key_tag` | text | no |  |  |
| `key_fingerprint` | text | no |  | UQ (user_id, provider, key_fingerprint) |
| `priority` | int4 | no | `1` |  |
| `enabled` | bool | no | `true` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `user_agent` | text | no | `'WealthPersonalStockResearch/1.0'::text` |  |
| `assigned_tickers` | text[] | no | `'{}'::text[]` |  |

Indexes:

- `wealth_provider_api_keys_order_idx`: (user_id, provider, enabled, priority)
- `wealth_provider_api_keys_pkey`: unique (id)
- `wealth_provider_api_keys_user_id_provider_key_fingerprint_key`: unique (user_id, provider, key_fingerprint)

### wealth_stock_advisor_agent_outputs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK (run_id) → wealth_stock_advisor_runs(id) |
| `ticker` | text | no |  |  |
| `agent_key` | text | no |  |  |
| `stage` | text | no |  |  |
| `round_no` | int4 | no | `1` |  |
| `provider` | text | yes |  |  |
| `model` | text | yes |  |  |
| `status` | text | no | `'completed'::text` |  |
| `output` | jsonb | no | `'{}'::jsonb` |  |
| `input_hash` | text | yes |  |  |
| `prompt_tokens` | int4 | yes |  |  |
| `completion_tokens` | int4 | yes |  |  |
| `estimated_cost_usd` | numeric(14,6) | yes |  |  |
| `started_at` | timestamptz | yes |  |  |
| `completed_at` | timestamptz | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_stock_advisor_agent_outputs_pkey`: unique (id)
- `wealth_stock_advisor_agent_outputs_run_idx`: (run_id, ticker, stage, round_no)

### wealth_stock_advisor_bull_bear_cases

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK (run_id) → wealth_stock_advisor_runs(id), UQ (run_id, ticker, side, agent_key) |
| `ticker` | text | no |  | UQ (run_id, ticker, side, agent_key) |
| `stock_name` | text | no |  |  |
| `exchange` | text | no | `'NSE'::text` |  |
| `side` | text | no |  | UQ (run_id, ticker, side, agent_key) |
| `agent_key` | text | no | `''::text` | UQ (run_id, ticker, side, agent_key) |
| `agent_name` | text | no | `''::text` |  |
| `thesis` | text | no |  |  |
| `key_points` | jsonb | no | `'[]'::jsonb` |  |
| `fundamental_evidence` | jsonb | no | `'{}'::jsonb` |  |
| `technical_evidence` | jsonb | no | `'{}'::jsonb` |  |
| `valuation` | jsonb | no | `'{}'::jsonb` |  |
| `catalysts` | jsonb | no | `'[]'::jsonb` |  |
| `risks` | jsonb | no | `'[]'::jsonb` |  |
| `sources` | jsonb | no | `'[]'::jsonb` |  |
| `confidence` | numeric(5,2) | yes |  |  |
| `target_price` | numeric(18,4) | yes |  |  |
| `time_horizon` | text | yes |  |  |
| `verdict` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_stock_advisor_bull_bear_cases_pkey`: unique (id)
- `wealth_stock_advisor_bull_bear_run_created_idx`: (run_id, created_at DESC)
- `wealth_stock_advisor_bull_bear_run_stock_side_agent_key`: unique (run_id, ticker, side, agent_key)

### wealth_stock_advisor_data_collection_runs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `started_at` | timestamptz | no | `now()` |  |
| `finished_at` | timestamptz | yes |  |  |
| `status` | text | no | `'running'::text` |  |
| `summary` | jsonb | no | `'{}'::jsonb` |  |
| `error` | text | yes |  |  |

Indexes:

- `wealth_stock_advisor_data_collection_runs_pkey`: unique (id)
- `wealth_stock_advisor_data_collection_runs_recent_idx`: (started_at DESC)

### wealth_stock_advisor_data_sources

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | yes |  | FK (run_id) → wealth_stock_advisor_data_collection_runs(id) |
| `instrument_id` | uuid | yes |  | FK (instrument_id) → wealth_instruments(id) |
| `ticker` | text | no |  | UQ (ticker, url) |
| `asset_type` | text | no |  |  |
| `source_type` | text | no |  |  |
| `title` | text | no |  |  |
| `url` | text | no |  | UQ (ticker, url) |
| `publisher` | text | yes |  |  |
| `published_at` | timestamptz | yes |  |  |
| `retrieved_at` | timestamptz | no | `now()` |  |
| `excerpt` | text | yes |  |  |
| `evidence` | jsonb | no | `'{}'::jsonb` |  |
| `verification_status` | text | no | `'unverified'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_stock_advisor_data_sources_pkey`: unique (id)
- `wealth_stock_advisor_data_sources_ticker_recent_idx`: (ticker, retrieved_at DESC)
- `wealth_stock_advisor_data_sources_ticker_url_key`: unique (ticker, url)
- `wealth_stock_advisor_data_sources_type_recent_idx`: (source_type, published_at DESC)

### wealth_stock_advisor_evaluations

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `prediction_id` | uuid | no |  | FK (prediction_id) → wealth_stock_advisor_predictions(id) |
| `evaluated_at` | timestamptz | no | `now()` |  |
| `observed_price` | numeric(18,4) | yes |  |  |
| `benchmark_return_pct` | numeric(12,4) | yes |  |  |
| `stock_return_pct` | numeric(12,4) | yes |  |  |
| `excess_return_pct` | numeric(12,4) | yes |  |  |
| `outcome` | text | no | `'pending'::text` |  |
| `notes` | text | yes |  |  |

Indexes:

- `wealth_stock_advisor_evaluations_pkey`: unique (id)
- `wealth_stock_advisor_evaluations_prediction_idx`: (prediction_id, evaluated_at DESC)

### wealth_stock_advisor_messages

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK (run_id) → wealth_stock_advisor_runs(id), UQ (run_id, sequence_no) |
| `sequence_no` | int4 | no |  | UQ (run_id, sequence_no) |
| `round_no` | int4 | no | `1` |  |
| `speaker` | text | no |  |  |
| `agent_key` | text | no | `''::text` |  |
| `message_type` | text | no | `'message'::text` |  |
| `content` | text | no |  |  |
| `metadata` | jsonb | no | `'{}'::jsonb` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `summary` | text | no | `''::text` |  |
| `ticker` | text | no | `''::text` |  |
| `asset_type` | text | no | `''::text` |  |
| `evidence_refs` | jsonb | no | `'[]'::jsonb` |  |
| `idempotency_key` | text | yes |  |  |

Indexes:

- `wealth_stock_advisor_messages_pkey`: unique (id)
- `wealth_stock_advisor_messages_run_idempotency_uq`: unique (run_id, idempotency_key) where (idempotency_key IS NOT NULL)
- `wealth_stock_advisor_messages_run_sequence_key`: unique (run_id, sequence_no)
- `wealth_stock_advisor_messages_run_ticker_round_idx`: (run_id, ticker, round_no, sequence_no)

### wealth_stock_advisor_predictions

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK (run_id) → wealth_stock_advisor_runs(id) |
| `ticker` | text | no |  |  |
| `action` | text | no |  |  |
| `as_of` | timestamptz | no | `now()` |  |
| `reference_price` | numeric(18,4) | yes |  |  |
| `target_price` | numeric(18,4) | yes |  |  |
| `horizon_days` | int4 | no |  |  |
| `benchmark` | text | no | `'NIFTY50'::text` |  |
| `thesis_hash` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_stock_advisor_predictions_pkey`: unique (id)

### wealth_stock_advisor_reports

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id) |
| `run_at` | timestamptz | no | `now()` |  |
| `report_text` | text | no | `''::text` |  |
| `report_json` | jsonb | no | `'{}'::jsonb` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `run_id` | uuid | yes |  | FK (run_id) → wealth_stock_advisor_runs(id) |

Indexes:

- `wealth_stock_advisor_reports_pkey`: unique (id)
- `wealth_stock_advisor_reports_run_id_uidx`: unique (run_id) where (run_id IS NOT NULL)
- `wealth_stock_advisor_reports_user_run_uq`: unique (user_id, run_at)

### wealth_stock_advisor_research_sources

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | yes |  | FK (run_id) → wealth_stock_advisor_runs(id), UQ (run_id, ticker, url) |
| `ticker` | text | no |  | UQ (run_id, ticker, url) |
| `source_type` | text | no | `'web'::text` |  |
| `title` | text | no |  |  |
| `url` | text | no |  | UQ (run_id, ticker, url) |
| `publisher` | text | yes |  |  |
| `published_at` | timestamptz | yes |  |  |
| `retrieved_at` | timestamptz | no | `now()` |  |
| `excerpt` | text | yes |  |  |
| `evidence` | jsonb | no | `'{}'::jsonb` |  |
| `verification_status` | text | no | `'unverified'::text` |  |
| `created_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_stock_advisor_research_sources_pkey`: unique (id)
- `wealth_stock_advisor_research_sources_run_id_ticker_url_key`: unique (run_id, ticker, url)
- `wealth_stock_advisor_research_sources_scheduled_ticker_url_uidx`: unique (ticker, url) where (run_id IS NULL)
- `wealth_stock_advisor_sources_run_ticker_idx`: (run_id, ticker, retrieved_at DESC)

### wealth_stock_advisor_run_jobs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `run_id` | uuid | no |  | FK (run_id) → wealth_stock_advisor_runs(id), UQ (run_id, stage) |
| `stage` | text | no |  | UQ (run_id, stage) |
| `status` | text | no | `'pending'::text` |  |
| `attempts` | int4 | no | `0` |  |
| `max_attempts` | int4 | no | `3` |  |
| `available_at` | timestamptz | no | `now()` |  |
| `locked_at` | timestamptz | yes |  |  |
| `completed_at` | timestamptz | yes |  |  |
| `last_error` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `step_no` | int4 | no | `0` |  |
| `step_attempts` | int4 | no | `0` |  |
| `idempotency_key` | text | yes |  |  |
| `payload` | jsonb | no | `'{}'::jsonb` |  |
| `lease_owner` | text | yes |  |  |

Indexes:

- `wealth_stock_advisor_jobs_debate_ready_idx`: (status, available_at, locked_at) where (stage = 'debate'::text)
- `wealth_stock_advisor_jobs_ready_idx`: (status, available_at, created_at)
- `wealth_stock_advisor_run_jobs_pkey`: unique (id)
- `wealth_stock_advisor_run_jobs_run_id_stage_key`: unique (run_id, stage)

### wealth_stock_advisor_runs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, run_key) |
| `run_key` | text | no |  | UQ (user_id, run_key) |
| `run_at` | timestamptz | no | `now()` |  |
| `status` | text | no | `'completed'::text` |  |
| `agent_count` | int4 | no | `9` |  |
| `created_at` | timestamptz | no | `now()` |  |
| `ticker` | text | yes |  |  |
| `stock_name` | text | yes |  |  |
| `asset_type` | text | yes |  |  |
| `idempotency_key` | text | yes |  |  |
| `next_step` | int4 | no | `0` |  |
| `total_steps` | int4 | no | `9` |  |
| `last_completed_round` | int4 | no | `0` |  |
| `last_completed_speaker` | text | yes |  |  |
| `progress_json` | jsonb | no | `'{}'::jsonb` |  |
| `last_error` | text | yes |  |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_stock_advisor_runs_pkey`: unique (id)
- `wealth_stock_advisor_runs_user_run_idx`: (user_id, run_at DESC)
- `wealth_stock_advisor_runs_user_run_key_key`: unique (user_id, run_key)
- `wealth_stock_advisor_runs_user_ticker_idx`: (user_id, ticker, run_at DESC)

### wealth_stock_advisor_schedule_runs

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | PK |
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), UQ (user_id, execution_key) |
| `execution_key` | text | no |  | UQ (user_id, execution_key) |
| `run_type` | text | no |  |  |
| `scheduled_date` | date | yes |  |  |
| `scheduled_for` | timestamptz | no |  |  |
| `started_at` | timestamptz | yes |  |  |
| `finished_at` | timestamptz | yes |  |  |
| `status` | text | no | `'queued'::text` |  |
| `attempt_count` | int4 | no | `0` |  |
| `tickers_total` | int4 | no | `0` |  |
| `tickers_submitted` | int4 | no | `0` |  |
| `tickers_failed` | int4 | no | `0` |  |
| `result_json` | jsonb | no | `'[]'::jsonb` |  |
| `last_error` | text | yes |  |  |
| `created_at` | timestamptz | no | `now()` |  |
| `updated_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_stock_advisor_schedule_execution_uq`: unique (user_id, execution_key)
- `wealth_stock_advisor_schedule_manual_active_uq`: unique (user_id) where ((run_type = 'manual'::text) AND (status = ANY (ARRAY['queued'::text, 'running'::text])))
- `wealth_stock_advisor_schedule_runs_due_idx`: (status, scheduled_for) where (run_type = 'scheduled'::text)
- `wealth_stock_advisor_schedule_runs_pkey`: unique (id)
- `wealth_stock_advisor_schedule_runs_user_recent_idx`: (user_id, created_at DESC)

### wealth_stock_advisor_settings

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `user_id` | uuid | no |  | FK (user_id) → wealth_users(id), PK |
| `enabled` | bool | no | `false` |  |
| `mode` | text | no | `'all'::text` |  |
| `selected_tickers` | jsonb | no | `'[]'::jsonb` |  |
| `schedule_timezone` | text | no | `'Asia/Kolkata'::text` |  |
| `schedule_time` | text | no | `'09:48'::text` |  |
| `last_run_at` | timestamptz | yes |  |  |
| `next_run_at` | timestamptz | yes |  |  |
| `last_status` | text | no | `'not_configured'::text` |  |
| `last_error` | text | yes |  |  |
| `updated_at` | timestamptz | no | `now()` |  |
| `schedule_frequency` | text | no | `'daily'::text` |  |
| `last_success_at` | timestamptz | yes |  |  |
| `last_scheduled_date` | date | yes |  |  |

Indexes:

- `wealth_stock_advisor_settings_pkey`: unique (user_id)

## Module: system

### wealth_schema_migrations

| Column | Type | Null | Default | Key |
|---|---|---|---|---|
| `id` | text | no |  | PK |
| `checksum` | text | no |  |  |
| `applied_at` | timestamptz | no | `now()` |  |

Indexes:

- `wealth_schema_migrations_pkey`: unique (id)

