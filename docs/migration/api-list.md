# API list

Every API of the new stack, one row each. Built from the old routes (`api/_routes/*.js`, the shared files they call, and the calls in `app.js`,
`offers.js`, `interest.js`). Screens are in [screens.md](screens.md), request and response fields in [dtos.md](dtos.md), columns in
[tables.md](tables.md) and [entities.md](entities.md).

## Conventions

- **Path:** the column shows the action under the module. BFF `POST /wealth/api/v1/<path>`; the BSS has the same path under
  `/wealth-service/api/v1/<path>`. Constants: `WealthConstants` (BFF), `WealthServiceConstants` (BSS), `ENDPOINTS` (UI).
- **Envelope:** every response is `ApiResponse<T>` (`data`, `status` 1 or 0, `errorCode`, `errorMessage`). A refused business rule is HTTP 202 with
  `status 0`; a missing or old token is 401 with an empty body.
- **Access:** **P** public · **U** signed-in user, checked against the role's menus (route guard, plan §6) · **A** admin only · **G** also accepted from
  an agent token (plan §18) · **S** system: a BSS scheduled job, not called over HTTP.
- **User scope:** every U, A and G action reads and writes only the caller's rows (`user_id` from the token context). Never from the body.
- **dryRun:** actions marked † accept `dryRun: true` and return what would be stored without storing it.
- **Save mode** ([kafka-redis.md](kafka-redis.md) §2): **A** the owner's own writes are saved at once and the cache is refreshed in the
  background; **B** agent, import and system writes go through Kafka and answer 202 with a request id; **C** reads are served from Redis. The per-API
  assignment is in that document; a write marked G is A for the owner and B for an agent.
- **Redis tier** ([kafka-redis.md](kafka-redis.md) §4.2): T1 hot read (always Redis, kept current by events), T2 warm read (cached when first read),
  T3 cold read (database only), T4 write (never cached, publishes an event), T5 login, logout and public (no caching). New API **DSH-02**
  `dashboard/badges` (T1): the notification counts only, from the summary hash, replacing the 3-minute full people-list poll.
- **State:** ✅ built · blank = to build. Names other than the built ones are **proposed** until their module starts.
- **Tables:** R read, W write. Shortened without the `wealth_` prefix.

## Customers

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| CUS-01 | `customers/users/login` | P | `LoginRequestDto` | `LoginResponseDto` | `POST /api/auth?action=login` | R users | ✅ |
| CUS-02 | `customers/users/register` | P (owner's key) | `RegisterRequestDto` | `LoginResponseDto` | `POST /api/auth?action=register` | W users | ✅ |
| CUS-03 | `customers/users/me` | U | — | `UserDto` | `GET /api/auth` | R users, role_menus | ✅ |
| CUS-04 | `customers/users/logout` | U | — | `Boolean` | `POST /api/auth?action=logout` | Redis only | ✅ |
| CUS-05 | `customers/users/logout-all` | U | — | `Boolean` | `POST /api/clear-session` | W users (`session_version`) | |
| CUS-06 | `customers/users/password/reset` | A | `PasswordResetRequestDto` | `Boolean` | `POST /api/auth?action=reset` | W users | ✅ |

## Admin

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| ADM-01 | `admin/roles/list` | A | — | `RolesOverviewDto` | `GET /api/roles` | R role_menus, users | ✅ |
| ADM-02 | `admin/roles/update-menus` | A | `RoleMenusDto` | `RoleMenusDto` | `POST /api/roles` | W role_menus | ✅ |
| ADM-03 | `admin/records/list` | A | `RecordsRequestDto` | `List<SnapshotDto>` | `GET /api/snapshot` | R snapshots | ✅ |

## Accounts

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| ACC-01 | `accounts/list` | U | — | `AccountsOverviewDto` | part of `GET /api/dashboard` | R accounts, account_subtypes, v_latest_balances | ✅ |
| ACC-02 | `accounts/detail` | U | `IdRequestDto` | `AccountDetailDto` | `GET /api/account-detail?id=` | R accounts, account_balances, transactions | ✅ |
| ACC-03 | `accounts/subtypes` | U | — | `List<AccountSubtypeDto>` | none: the old app reads `account_subtypes` inside other routes; new, so forms and uploads share one list | R account_subtypes | ✅ |
| ACC-04 | `accounts/create` | U, G | `AccountCreateRequestDto` | `AccountDto` | `POST /api/accounts` | W accounts, account_balances | |
| ACC-05 | `accounts/fd-terms/update` | U, G | `FdTermsRequestDto` | `AccountDto` | `PATCH /api/accounts` | W accounts | |
| ACC-06 | `accounts/balances/record` † | U, G | `BalanceRecordRequestDto` | `BalanceRecordResultDto` | `POST /api/balances` | W account_balances, accounts | |
| ACC-07 | `accounts/splits/list` | U | `AccountIdRequestDto` | `List<AccountSplitDto>` | `GET /api/splits?accountId=` | R account_splits, account_split_balances, account_split_moves | ✅ |
| ACC-08 | `accounts/splits/balances/record` † | U, G | `SplitBalanceRequestDto` | `AccountSplitDto` | `POST /api/splits/balances` | W account_split_balances | |
| ACC-09 | `accounts/splits/moves/create` † | U, G | `SplitMoveRequestDto` | `AccountSplitDto` | `POST /api/splits/moves` | W account_split_moves | |

## Dashboard

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| DSH-01 | `dashboard/view` | U | `DashboardRequestDto` | `DashboardDto` | `GET /api/dashboard` | R accounts, v_latest_balances, transactions, holdings, v_latest_prices, interest_ledger, planned_bills, reward_balances, broker_ledger | |
| DSH-02 | `dashboard/badges` | U | — | `BadgesDto` (`lendRequests`, `billsDue`, `toReview`) | none: replaces the old 3-minute `GET /api/loans` poll made only for the badge | R Redis summary hash (DB only on a miss) | |

## Transactions

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| TXN-01 | `transactions/list` | U | `TransactionPageRequestDto` | `PageDto<TransactionDto>` | `GET /api/ledger` | R transactions, category_symbols | Built 2026-11-27 (filters, keyset cursor, cached first page, `transactions/refresh`) |
| TXN-02 | `transactions/create` | U | `TransactionCreateRequestDto` | `TransactionDto` | `POST /api/ledger` | W transactions | Built 2026-11-27 |
| TXN-03 | `transactions/delete` | U | `IdRequestDto` | `Boolean` | `DELETE /api/ledger?id=` | W transactions, offer_uses | Built 2026-11-27 |
| TXN-04 | `transactions/review/list` | U | — | `List<PendingTransactionDto>` | `GET /api/transaction-accept` | R transactions, v_latest_balances, account_offers, offer_uses | |
| TXN-05 | `transactions/review/accept` | U | `AcceptRequestDto` | `AcceptResultDto` | `POST /api/transaction-accept {action:'accept'}` | W transactions, account_balances, offer_uses | |
| TXN-06 | `transactions/review/apply-offers` | U | `AcceptRequestDto` | `AcceptResultDto` | `{action:'apply_offers'}` | W offer_uses | |
| TXN-07 | `transactions/review/dismiss` | U | `TransactionIdRequestDto` | `Boolean` | `{action:'dismiss'}` | W transactions | |
| TXN-08 | `transactions/assign/suggestions` | U, G | — | `List<AssignSuggestionDto>` | `GET /api/transaction-review` | R transactions, accounts | |
| TXN-09 | `transactions/assign/update` | U, G | `AssignRequestDto` | `Integer` (rows) | `POST /api/transaction-review {action:'assign'}` | W transactions | |
| TXN-10 | `transactions/duplicate/update` | U, G | `DuplicateRequestDto` | `Boolean` | `{action:'mark_duplicate'}` | W transactions | |
| TXN-11 | `transactions/category/similar` | U | `CategorySetRequestDto` | `CategorySimilarDto` | new | R transactions, wealth_category_rules | Built 2026-12-09 (payee, earlier count, rule, locked) |
| TXN-12 | `transactions/category/set` | U | `CategorySetRequestDto` | `CategorySetResultDto` | new | W transactions, wealth_category_rules | Built 2026-12-09 (optional rule, optional earlier payments) |
| TXN-13 | `transactions/category/rules` | U | — | `CategoryRuleListDto` | new | R wealth_category_rules | Built 2026-12-09 |
| TXN-14 | `transactions/category/rule/delete` | U | `IdRequestDto` | `Boolean` | new | W wealth_category_rules | Built 2026-12-09 |

## Investments

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| INV-01 | `investments/holdings/list` | U | — | `List<HoldingDto>` | part of `GET /api/dashboard` | R holdings, instruments, v_latest_prices, accounts | |
| INV-02 | `investments/holdings/update` † | U, G | `HoldingUpdateRequestDto` | `HoldingDto` | `PUT /api/holdings` | W holdings | |
| INV-07 | `investments/holdings/save` | U, admin | `HoldingSaveRequestDto` | `HoldingDto` | none (new: add or correct a holding by hand; the old `PUT /api/holdings` only corrected one) | W instruments, holdings, instrument_prices | Built 2026-11-27 |
| INV-03 | `investments/positions/create-fd` | U | `FdCreateRequestDto` | `AccountDto` | `POST /api/positions` | W accounts, account_balances (v2 only) | |
| INV-04 | `investments/prices/record` † | U, G | `PriceRecordRequestDto` | `PriceRecordResultDto` | `POST /api/prices` | W instrument_prices | |
| INV-05 | `investments/angel/view` | A | — | `AngelOneDto` | `GET /api/angel` | none (Angel One SmartAPI, read only) | |
| INV-06 | daily price refresh | S | — | — | cron `refresh-market-prices` | W instrument_prices | |
| INV-08 | `investments/bond/list` | U | — | `BondListDto` | none (new: each bond held, its terms and its payout calendar) | R holdings, accounts, instruments, bond_terms, bond_payouts | Built 2026-12-09 |
| INV-09 | `investments/bond/lookup` | U, admin | `BondLookupRequestDto` | `BondLookupDto` | none (new: reads a bond's terms from the web through Exa; saves nothing) | R connections (the Exa key) | Built 2026-12-09 |
| INV-10 | `investments/bond/save` | U, admin | `BondSaveRequestDto` | `BondDto` | none (new: saves the holding, the bond's terms and its payout calendar; `previewOnly` returns the calendar and saves nothing) | W instruments, holdings, instrument_prices, bond_terms, bond_payouts | Built 2026-12-09 |

## Interest

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| INT-01 | `interest/view` | U | — | `InterestViewDto` | `GET /api/interest` | R interest_ledger, interest_links, interest_products, interest_rates, interest_statements, interest_sources | |
| INT-02 | `interest/rates/record` † | U, G | `InterestRateRequestDto` | `InterestRateDto` | `POST /api/interest/rates` | W interest_rates | |
| INT-03 | `interest/accounts/update` | U | `InterestAccountRequestDto` | `InterestLinkDto` | `POST /api/interest/accounts` | W interest_links, interest_products | |
| INT-04 | nightly accrual | S | — | — | cron `nightly`, `interest-accrual` | W interest_ledger | |

`interest/run` and `interest/credits` are retired (410) in the old app and are not migrated.

## Obligations

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| OBL-01 | `obligations/list` | U | — | `List<ObligationDto>` | `GET /api/obligations` | R recurring_obligations, payment_occurrences, accounts | |
| OBL-02 | `obligations/bills/list` | U | — | `BillsOverviewDto` | `GET /api/planned-bills` | R planned_bills, subscriptions, recurring_obligations, accounts | |
| OBL-03 | `obligations/bills/update-status` | U | `BillStatusRequestDto` | `PlannedBillDto` | `PATCH /api/planned-bills` | W planned_bills, payment_occurrences | |

## Rewards and offers

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| RWD-01 | `rewards/view` | U | — | `RewardsOverviewDto` | `GET /api/rewards` | R reward_programs, reward_balances, reward_events, transactions | |
| RWD-02 | `rewards/balances/record` † | U, G | `RewardBalanceRequestDto` | `RewardBalanceDto` | `POST /api/rewards/balances` | W reward_balances | |
| RWD-03 | `rewards/events/record` † | U, G | `RewardEventRequestDto` | `RewardEventDto` | `POST /api/rewards/events` | W reward_events | |
| RWD-04 | `rewards/programs/save` | U, G | `RewardProgramRequestDto` | `RewardProgramDto` | `POST /api/rewards/programs` | W reward_programs | |
| RWD-05 | `rewards/offers/list` | U | — | `OffersOverviewDto` | `GET /api/account-offers` | R account_offers, offer_uses, accounts, reward_programs | |
| RWD-06 | `rewards/offers/save` | U | `OfferSaveRequestDto` | `OfferDto` | `POST /api/account-offers` | W account_offers | |
| RWD-07 | `rewards/offers/undo-use` | U | `OfferIdRequestDto` | `OfferDto` | `{action:'undo_use'}` | W offer_uses | |
| RWD-08 | `rewards/offers/delete` | U | `IdRequestDto` | `Boolean` | `DELETE /api/account-offers?id=` | W account_offers | |
| RWD-09 | `rewards/earnings/list` | U | — | `OfferEarningsDto` | `GET /api/offer-earnings` | R offer_uses, transactions, accounts | |
| RWD-10 | `rewards/earnings/received` | U | `EarningReceivedRequestDto` | `OfferEarningDto` | `{action:'received'}` | W offer_uses | |
| RWD-11 | `rewards/earnings/reopen` | U | `EarningIdRequestDto` | `OfferEarningDto` | `{action:'expected'}` | W offer_uses | |
| RWD-12 | `rewards/earnings/receiving-account` | U | `EarningAccountRequestDto` | `OfferEarningDto` | `{action:'receive_account'}` | W offer_uses | |
| RWD-13 | `rewards/earnings/cancel` | U | `EarningIdRequestDto` | `OfferEarningDto` | `{action:'cancel'}` | W offer_uses | |

## People

| ID | Path | Access | Request | Response | Old route (`/api/loans…`, every POST †) | Tables | State |
|---|---|---|---|---|---|---|---|
| PPL-01 | `people/list` | U | — | `PeopleOverviewDto` | `GET /api/loans` | R people, person_entries, person_rollups, bill_splits, bill_split_shares, lend_requests, lend_comments, transactions | Built 2026-11-27 (BSS, BFF, UI); cached read with `people/refresh` |
| PPL-02 | `people/persons/save` † | U | `PersonSaveRequestDto` | `PersonDto` | `/people` | W people | |
| PPL-03 | `people/entries/create` † | U | `PersonEntryRequestDto` | `PersonEntryDto` | `/entries` | W person_entries | |
| PPL-04 | `people/entries/move` † | U | `EntryMoveRequestDto` | `PersonEntryDto` | `/entries/move` | W person_entries, people | |
| PPL-05 | `people/entries/note` † | U | `EntryNoteRequestDto` | `PersonEntryDto` | `/entries/note` (not routed today) | W person_entries | |
| PPL-06 | `people/splits/create` † | U | `SplitCreateRequestDto` | `BillSplitDto` | `/splits` | W bill_splits, bill_split_shares, person_entries | |
| PPL-07 | `people/splits/cancel` † | U | `SplitIdRequestDto` | `BillSplitDto` | `/splits/cancel` | W bill_splits | |
| PPL-08 | `people/shares/paid` † | U | `SharePaidRequestDto` | `PersonEntryDto` | `/shares/paid` | W bill_split_shares, person_entries | |
| PPL-09 | `people/records/update` † | U | `RecordStatusRequestDto` | `Boolean` | `/records` | W person_entries, bill_splits | |
| PPL-10 | `people/persons/names` † | U | `PersonNameRequestDto` | `PersonDto` | `/people/names` | W person_aliases | |
| PPL-11 | `people/persons/merge` † | U | `PersonMergeRequestDto` | `PersonDto` | `/people/merge` | W people, person_entries, person_aliases | |
| PPL-12 | `people/share/update` † | U | `ShareLinkRequestDto` | `ShareLinkDto` | `/share` | W people | |
| PPL-13 | `people/requests/decide` † | U | `LendDecisionRequestDto` | `LendRequestDto` | `/requests/decide` | W lend_requests, person_entries, account_balances | |
| PPL-14 | `people/roundoff` † | U | `RoundOffRequestDto` | `PersonRollupDto` | `/roundoff` | W person_rollups, person_entries | |
| PPL-15 | `people/comments/create` † | U | `CommentRequestDto` | `LendCommentDto` | `/comments` (not routed today) | W lend_comments | |
| PPL-16 | `people/public/view` | P (link token) | `LendTokenRequestDto` | `LendViewDto` | `GET /l/:token` | R people, person_entries, bill_split_shares, lend_requests | |
| PPL-17 | `people/public/paid` | P (link token) | `LendPaidRequestDto` | `LendRequestDto` | `POST /api/lend-view` | W lend_requests | |

## Uploads

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| UPL-01 | `uploads/list` | U | — | `UploadsOverviewDto` | `GET /api/uploads` | R upload_screenshots, accounts | |
| UPL-02 | `uploads/delete` | U | `IdRequestDto` | `Boolean` | `DELETE /api/uploads?id=` | W upload_screenshots | |
| UPL-03 | `uploads/sheets/save` | U | `SheetUploadRequestDto` | `SheetUploadResultDto` | `POST /api/uploads {password, transactions…}` | W transactions, accounts, account_balances, people, person_entries, holdings | |
| UPL-04 | `uploads/screenshots/read` | U | `ScreenshotRequestDto` | `ScreenshotResultDto` | `POST /api/uploads {password, screenshot}` | W upload_screenshots, transactions | |
| UPL-05 | `uploads/emails/record` † | G | `EmailImportRequestDto` | `EmailImportResultDto` | `POST /api/email-imports` | W email_imports, transactions | |
| UPL-06 | `uploads/emails/seen` | G | `MessageIdsRequestDto` | `List<String>` | `GET /api/email-imports/seen` | R email_imports | |

## Quality and jobs

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| QLT-01 | `quality/list` | A | — | `DataQualityDto` | `GET /api/data-quality` | R sync_issues, data_quality_acceptances, account_balances, instruments, interest_*, job_runs, transactions | |
| QLT-02 | `quality/accept` | A | `IssueAcceptRequestDto` | `IssueAcceptanceDto` | `POST /api/data-quality {issueId, reason}` | W data_quality_acceptances | |
| QLT-03 | `quality/prices/reject` | A | `PriceRejectRequestDto` | `Boolean` | `{action:'reject_price'}` | W instrument_prices | |
| QLT-04 | `quality/prices/change` | A | `PriceChangeRequestDto` | `Boolean` | `{action:'change_price'}` | W instrument_prices | |
| QLT-05 | `quality/reconcile` | A | — | `ReconcileDto` | `GET /api/reconcile` | R accounts, positions, holdings (v1 against v2) | |
| JOB-01 | `jobs/list` | A | — | `JobsOverviewDto` | `GET /api/jobs` | R scheduled_jobs, scheduled_job_runs, job_queue | |
| JOB-02 | `jobs/update` | A | `JobUpdateRequestDto` | `Boolean` | `PUT /api/jobs` | W scheduled_jobs | |
| JOB-03 | `jobs/run-now` | A | `IdRequestDto` | `JobRunDto` | `POST /api/jobs/run-now` | W scheduled_job_runs | |
| JOB-04 | queue worker, dispatch, backup, nightly, probe | S | — | — | `jobs/worker`, `jobs/dispatch`, `backup`, `nightly`, `jobs/test` | W job_queue, job_runs | |

## Advisor

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| ADV-01 | `advisor/reports/list` | A | `RunIdRequestDto` | `AdvisorOverviewDto` | `GET /api/stock-advisor?run_id=` | R stock_advisor_runs, reports, messages, bull_bear_cases, settings, holdings | |
| ADV-02 | `advisor/reports/record` | G | `AdvisorReportRequestDto` | `AdvisorReportSavedDto` | `POST /api/stock-advisor` | W stock_advisor_runs, reports, messages, bull_bear_cases | |
| ADV-03 | `advisor/settings/view` | A | — | `AdvisorSettingsDto` | `GET /api/stock-advisor/settings` | R stock_advisor_settings | |
| ADV-04 | `advisor/settings/save` | A | `AdvisorSettingsDto` | `AdvisorSettingsDto` | `POST /api/stock-advisor/settings` | W stock_advisor_settings | |
| ADV-05 | `advisor/free-run` | A | `FreeRunRequestDto` | `AdvisorRunDto` | `POST /api/stock-advisor/free-run` | W stock_advisor_runs | |
| ADV-06 | `advisor/debate/start` | A | `DebateStartRequestDto` | `AdvisorRunDto` | `debate/start` | W stock_advisor_runs, job_queue | |
| ADV-07 | `advisor/debate/progress` | A | `RunIdRequestDto` | `DebateProgressDto` | `debate/progress` | R stock_advisor_runs, messages | |
| ADV-08 | `advisor/debate/queue` | A | — | `DebateQueueDto` | `debate/queue` | R job_queue | |
| ADV-09 | `advisor/debate/resume` | A | `RunIdRequestDto` | `AdvisorRunDto` | `debate/resume` | W stock_advisor_runs, job_queue | |
| ADV-10 | debate worker | S | — | — | `debate/worker` | W stock_advisor_* | |
| ADV-11 | `advisor/schedule/view` | A | — | `AdvisorScheduleDto` | `GET stock-advisor/schedule` | R stock_advisor_settings, stock_advisor_schedule_runs | |
| ADV-12 | `advisor/schedule/save` | A | `AdvisorScheduleRequestDto` | `AdvisorScheduleDto` | `PUT stock-advisor/schedule` | W stock_advisor_settings | |
| ADV-13 | `advisor/schedule/run-now` | A | — | `AdvisorRunDto` | `stock-advisor/schedule/run-now` | W stock_advisor_schedule_runs | |
| ADV-14 | scheduled run, data collection | S | — | — | `stock-advisor/scheduled-run`, `stock-advisor/data-collection` | W stock_advisor_schedule_runs, data_collection_runs, data_sources | |
| ADV-15 | `advisor/ai-data/list` | A | `AiDataFilterRequestDto` | `AiDataDto` | `GET /api/ai-data` | R stock_advisor_research_sources, data_sources, runs | |
| ADV-16 | `advisor/api-usage/list` | A | — | `ApiUsageDto` | `GET /api/api-usage` | R api_audit | |
| ADV-17 | `advisor/providers/status` | A | — | `ProviderStatusDto` | `POST /api/providers {action:'status'}` | R provider_api_keys, api_audit | |
| ADV-18 | `advisor/providers/research` | A | `ProviderResearchRequestDto` | `ProviderResearchDto` | `{action:'research'}` | R api_audit (calls Exa, Massive) | |
| ADV-19 | `advisor/providers/keys/view` | A | `ProviderRequestDto` | `ProviderKeyDto` | `{action:'provider_key_get'}` | R provider_api_keys (masked) | |
| ADV-20 | `advisor/providers/keys/save` | A | `ProviderKeySaveRequestDto` | `ProviderKeyDto` | `{action:'provider_key_save'}` | W provider_api_keys | |
| ADV-21 | `advisor/providers/keys/delete` | A | `ProviderRequestDto` | `Boolean` | `{action:'provider_key_delete'}` | W provider_api_keys | |
| ADV-22 | `advisor/providers/fincrux/list` | A | — | `FincruxKeysDto` | `{action:'fincrux_keys'}` | R provider_api_keys | |
| ADV-23 | `advisor/providers/fincrux/add` | A | `FincruxKeyRequestDto` | `FincruxKeysDto` | `{action:'fincrux_key_add'}` | W provider_api_keys | |
| ADV-24 | `advisor/providers/fincrux/update` | A | `FincruxKeyRequestDto` | `FincruxKeysDto` | `{action:'fincrux_key_update'}`, `fincrux_key_configure` | W provider_api_keys | |
| ADV-25 | `advisor/providers/fincrux/delete` | A | `IdRequestDto` | `FincruxKeysDto` | `{action:'fincrux_key_delete'}` | W provider_api_keys | |

## System

| ID | Path | Access | Request | Response | Old route | Tables | State |
|---|---|---|---|---|---|---|---|
| SYS-01 | `GET /wealth/api/v1/health` | P | — | `bff, bss, db, redis` | `GET /api/health` (settings presence) | none | ✅ |
| SYS-02 | `GET /actuator/health` (BFF, BSS) | P | — | Spring health | — | none | ✅ |

## Totals

| Module | APIs over HTTP | System jobs | Built |
|---|---|---|---|
| customers | 6 | 0 | 5 |
| admin | 3 | 0 | 3 |
| accounts | 9 | 0 | 0 |
| dashboard | 2 | 0 | 0 |
| transactions | 10 | 0 | 0 |
| investments | 5 | 1 | 0 |
| interest | 3 | 1 | 0 |
| obligations | 3 | 0 | 0 |
| rewards | 13 | 0 | 0 |
| people | 17 | 0 | 0 |
| uploads | 6 | 0 | 0 |
| quality and jobs | 8 | 1 | 0 |
| advisor | 23 | 2 | 0 |
| system | 2 | 0 | 2 |
| **Total** | **110** | **5** | **10** |
