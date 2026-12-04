# DTOs

Request and response objects for every API in [api-list.md](api-list.md). Request fields are taken from the fields the old code reads
(`b.<field>` in each handler and in `_ingest.js`, `_loans.js`, `_offers.js`, `_rewards.js`, `_lendshare.js`); when a module starts, its handler is read
again and this list corrected if it differs.

## 1. Rules

- **One place:** DTOs live in `wealth-common`, package `com.wealth.common.model.dto.<module>` (as `customer` today), used by both the BFF and the
  BSS. The UI has the same shapes in `src/lib/types.ts`. A shape is never defined twice.
- **Built from entities, not copied:** a response DTO is a projection of its entity ([entities.md](entities.md)) through `GenericAssembler`, without
  `userId` and internal columns, plus the derived fields listed here. Field names and types follow the entity.
- **Types in JSON:** money is a decimal string or number mapped to `BigDecimal` (never `double`); a date is `YYYY-MM-DD` (`java.util.Date`, IST); a
  time is ISO-8601 (`java.sql.Timestamp`); ids are UUID strings.
- **Never in a request:** `userId`. It comes from the token.
- **Never in a response:** password hashes, tokens other than the login token, API keys (only masked), other users' rows.
- **Validation:** the BFF validator checks shape (required, length, format); the BSS checks the business rule and ownership. Rules below come from
  the old code.
- **Not yet extracted:** these are designed or inferred, not read field by field from the old code, and are confirmed when their module starts:
  `DashboardDto`, `InterestViewDto`, `AccountDetailDto` (derived fields), `RecordStatusRequestDto` (action values), `CommentRequestDto`,
  `ShareLinkRequestDto`, `LendDecisionRequestDto` (`decision`), `LendViewDto`, `DataQualityDto`, `ReconcileDto` (shape), and every advisor request
  (`AdvisorReportRequestDto`, `FreeRunRequestDto`, `DebateStartRequestDto`). All other request fields were read from the old handlers.

## 2. Common

| DTO | Fields | Used by |
|---|---|---|
| `ApiResponse<T, M>` | `data: T`, `status: int` (1 ok, 0 refused), `errorCode`, `errorMessage`, `meta: M` | every response (exists in `wealth-common`) |
| `IdRequestDto` | `id: String` (UUID, required) | detail, delete, run-now |
| `AccountIdRequestDto` | `accountId: String` (UUID, required) | ACC-07 |
| `TransactionIdRequestDto` | `transactionId: String` (UUID, required) | TXN-07 |
| `RunIdRequestDto` | `runId: String` (optional; latest when empty) | ADV-01, ADV-07, ADV-09 |
| `PageDto<T>` | `items: List<T>`, `nextCursor: String` (null on the last page) | lists that page |
| `DryRun` (field, not a class) | `dryRun: Boolean` (default false) | every write marked † |

## 3. Customers (built: `com.wealth.common.model.dto.customer`)

| DTO | Fields | Rules |
|---|---|---|
| `LoginRequestDto` ✅ | `email`, `password` | email trimmed, lowercased, valid, ≤ 254; password ≤ 200 |
| `RegisterRequestDto` ✅ | `email`, `password`, `secretKey` | password 10–200; key must match `WEALTH_ACCESS_KEY` |
| `PasswordResetRequestDto` ✅ | `email`, `newPassword` | admin only; password 10–200 |
| `LoginResponseDto` ✅ | `token`, `expiresIn: long`, `user: UserDto` | token never reaches the browser (UI keeps it in the cookie) |
| `UserDto` ✅ | `id`, `email`, `role` (`admin` or `user`), `menus: List<String>` (null = every menu) | from `WealthUserEntity` |

## 4. Admin

| DTO | Fields | Rules |
|---|---|---|
| `MenuDto` | `key`, `label`, `group` (Money, Activity, Tools) | the 12 menus of `_roles.js`, one constant list |
| `RoleDto` | `role`, `label`, `users: int`, `locked: boolean`, `menus: List<String>` | admin is locked with every menu |
| `RolesOverviewDto` | `menus: List<MenuDto>`, `roles: List<RoleDto>` | ADM-01 |
| `RoleMenusDto` | `role`, `menus: List<String>` | request and response; role must be `user`; at least one menu; only known keys. `RoleDto` extends it (adds label, users, locked; menus empty when locked) |
| `RecordsRequestDto` | `q: String`, `type: String` (both optional) | search and type chip, done in the query |
| `SnapshotDto` | `id`, `sourceKey`, `sourceName`, `snapshotDate`, `payload` (JSON), `createdAt` | from `wealth_snapshots`; `createdAt` is the entity's `crtdDt` (the service sets it: the assembler copies same-named fields only) |

## 5. Accounts

| DTO | Fields | Rules |
|---|---|---|
| `AccountDto` | `id`, `accountKey`, `bankName`, `accountName`, `subtypeCode`, `category` (from the subtype), `maskedIdentifier`, `currency`, `status`, `balance: BigDecimal`, `balanceAsOf`, `balanceStatus` (verified, reported, estimated, stale), `fdPrincipal`, `fdBookedOn`, `fdMaturityOn`, `fdPayout`, `fdCompounding` | balance fields come from `wealth_v_latest_balances`, not from the copied columns on `wealth_accounts` ([db-review.md](db-review.md) §5) |
| `AccountSubtypeDto` | `code`, `category`, `label`, `valuation`, `sortOrder` | from `wealth_account_subtypes` |
| `AccountDetailDto` | `account: AccountDto`, `balances: List<AccountBalanceDto>`, `monthIn`, `monthOut` (this month, IST), `transactions: List<TransactionDto>` (latest 25) | own account only; 404 code when not the caller's |
| `AccountBalanceDto` | `asOf`, `balance`, `status`, `note`, `enteredBy`, `confirmedAt`, `rejectedAt`, `rejectedReason` | from `wealth_account_balances` |
| `AccountCreateRequestDto` | `subtype` (required, a known code), `institution` (required), `name` (required), `maskedIdentifier`, `currency` (INR or USD), `fdTerms: FdTermsDto` | |
| `FdTermsDto` | `principal`, `bookedOn`, `maturityOn`, `payout`, `compounding` | |
| `FdTermsRequestDto` | `accountId`, `fdTerms: FdTermsDto` | fixed-deposit accounts only |
| `BalanceRecordRequestDto` † | `accountId` (required), `balance` (required), `asOf`, `status`, `note` | a screenshot balance is stored `reported`, never `verified`; `pending_reconciliation` refused |
| `BalanceRecordResultDto` | `stored: boolean`, `balance: AccountBalanceDto`, `reason` (why not stored, for a dry run or an older value) | |
| `AccountSplitDto` | `id`, `splitKey`, `name`, `kind`, `goalAmount`, `purpose`, `sortOrder`, `estimatedBalance`, `balanceStatus`, `balanceAsOf`, `moves: List<SplitMoveDto>` | from `wealth_account_splits`, `…_split_balances`, `…_split_moves`; the estimate is balance + later moves, as in `_splits.js` |
| `SplitBalanceRequestDto` † | `splitId`, `balance`, `asOf`, `note` | |
| `SplitMoveRequestDto` † | `splitId`, `amount` (+ in, − out), `occurredOn`, `transactionId`, `note` | |

## 6. Dashboard

| DTO | Fields | Rules |
|---|---|---|
| `DashboardRequestDto` | `model: String` (`v1` or `v2`, optional) | v1 only for owner comparison |
| `BadgesDto` | `lendRequests`, `billsDue`, `toReview` (integers) | DSH-02; read from the summary hash, never counted per request |
| `DashboardDto` | `netWorth`, `parts` (banks, investments, liabilities, each with total and status), `spendThisMonth`, `spendByCategory: List<{category, amount}>`, `monthly: List<{month, income, expense}>`, `interestThisMonth`, `alerts: {billsDue, toReview, lendRequests}`, `rewardsValue` (owner, not in net worth), `generatedAt`, `dataVersion` | summary only; lists belong to their own APIs |

## 7. Transactions

| DTO | Fields | Rules |
|---|---|---|
| `TransactionDto` | `id`, `kind`, `category`, `description`, `amount`, `accountId`, `account` (label), `occurredOn`, `externalRef`, `reviewStatus`, `duplicateOf`, `createdAt` | from `wealth_transactions` |
| `TransactionPageRequestDto` | `cursor`, `size` (default as old `PAGE_DEFAULT`), `q`, `kind`, `accountId`, `from`, `to` | keyset on `(occurred_on, id)` |
| `TransactionCreateRequestDto` | `kind` (income, expense, transfer, investment, liability), `category` (≤ 60), `description` (≤ 180), `amount` (> 0, ≤ 10^12), `accountId` or `account` (name), `date` (`YYYY-MM-DD`), `externalRef` | account must be the caller's; a recorded `externalRef` is refused |
| `PendingTransactionDto` | `transaction: TransactionDto`, `balanceAfter`, `matchingOffers: List<OfferDto>` | TXN-04 |
| `AcceptRequestDto` | `transactionId`, `applyOfferIds: List<String>` (optional: automatic offers when empty) | |
| `AcceptResultDto` | `transaction`, `balance: AccountBalanceDto`, `appliedOffers: List<OfferEarningDto>` | |
| `AssignSuggestionDto` | `transactionId`, `suggestions: List<{accountId, label, reason}>` | |
| `AssignRequestDto` | `assignments: List<{transactionId, accountId}>` | |
| `DuplicateRequestDto` | `transactionId`, `duplicateOf` (null unmarks) | |

## 8. Investments

| DTO | Fields | Rules |
|---|---|---|
| `HoldingDto` | `accountId`, `instrumentId`, `instrument` (symbol, name, assetClass, currency), `quantity`, `investedValue`, `price`, `priceAsOf`, `priceSource`, `value`, `gain`, `stale: boolean` | from `wealth_holdings`, `wealth_instruments`, `wealth_v_latest_prices` |
| `HoldingUpdateRequestDto` † | `accountId`, `instrumentId`, `quantity`, `investedValue`, `asOf`, `evidence`, `releasePriceHold` | |
| `FdCreateRequestDto` | `name`, `institutionName`, `investedValue`, `currentValue`, `interestRate`, `maturityDate` | writes the v2 fixed-deposit account only |
| `PriceRecordRequestDto` † | `items: List<{assetClass, symbol, price, currency, asOf, source, fxToInr}>` | |
| `PriceRecordResultDto` | `stored: int`, `skipped: List<{symbol, reason}>` | a held price or the metal policy skips |
| `AngelOneDto` | `connected`, `missing: List<String>` (setting names only), `fetchedAt`, `holdings`, `funds`, `positions` | read only |

## 9. Interest

| DTO | Fields | Rules |
|---|---|---|
| `InterestViewDto` | `accounts: List<{account, rate, accruedThisMonth, credited, ledger: List<{day, amount, status}>}>`, `monthTotals`, `sources` | from the interest tables |
| `InterestRateRequestDto` † | `accountId`, `annualRatePercent`, `effectiveFrom`, `evidence` | verified rate period |
| `InterestRateDto` | from `wealth_interest_rates` | |
| `InterestAccountRequestDto` | `accountId`, `annualRatePercent`, `creditFrequency`, `creditAnchor`, `payoutAccountId`, `paused`, `recordMode`, `balanceMaxAgeDays`, `fdTerms` | own account; fields read in `_interest.js`, split between the two requests confirmed when the module starts |
| `InterestLinkDto` | from `wealth_interest_links` | |

## 10. Obligations

| DTO | Fields | Rules |
|---|---|---|
| `ObligationDto` | from `wealth_recurring_obligations` plus `account` (label) and `nextOccurrence` | |
| `PlannedBillDto` | `id`, `obligationId`, `title`, `amount`, `dueDate`, `category`, `payee`, `referenceMasked`, `recurrence`, `status`, `account` | from `wealth_planned_bills` (fields as the old query) |
| `SubscriptionDto` | `id`, `obligationId`, `providerName`, `amount`, `amountType`, `frequency`, `status`, `nextDueDate`, `merchantId`, `account` | from `wealth_subscriptions` |
| `BillsOverviewDto` | `bills: List<PlannedBillDto>`, `subscriptions: List<SubscriptionDto>`, `commitments: List<ObligationDto>` | OBL-02 |
| `BillStatusRequestDto` | `id`, `status` (paid, cancelled, planned) | |

## 11. Rewards and offers

| DTO | Fields | Rules |
|---|---|---|
| `RewardsOverviewDto` | `programs: List<RewardProgramDto>` with latest balance and ₹ value where a rate is known, `cashback` from transactions | points never in net worth |
| `RewardProgramDto` | from `wealth_reward_programs` | |
| `RewardProgramRequestDto` | `programId` or `programKey`, `name`, `provider`, `unit`, `accountId`, `inrPerUnit`, `rateSource`, `rateAsOf`, `minRedeem`, `redeemNote`, `expiryNote` | a rate needs its source |
| `RewardBalanceRequestDto` † | `programId`, `units`, `asOf`, `expiresOn`, `note` | |
| `RewardBalanceDto` | from `wealth_reward_balances` | |
| `RewardEventRequestDto` † | `programId`, `kind` (earned, redeemed, expired, adjusted), `units`, `inrValue`, `occurredOn`, `transactionId`, `note` | |
| `RewardEventDto` | from `wealth_reward_events` | |
| `OfferDto` | from `wealth_account_offers` plus `uses` and the money still to arrive | |
| `OffersOverviewDto` | `offers: List<OfferDto>` | accounts come from ACC-01, not embedded |
| `OfferSaveRequestDto` | `id` (empty = new), `accountId`, `receiveAccountId`, `programId`, `title`, `merchants`, `benefitType`, `benefitValue`, `maxBenefit`, `minSpend`, `maxSpend`, `maxUses`, `period`, `periodMaxBenefit`, `periodMaxUses`, `frequency`, `cycleDay`, `weekdays`, `paymentMode`, `applyMode`, `creditTiming`, `couponCode`, `blockAmount`, `exclusiveGroup`, `rewardUnit`, `validFrom`, `validTo`, `active`, `verifyStatus`, `lastCheckedOn`, `sourceUrl`, `notes`, `preset` | |
| `OfferIdRequestDto` | `offerId` | |
| `OfferEarningDto` | from `wealth_offer_uses` plus `suggestedCredit` | |
| `OfferEarningsDto` | `expected`, `received`, `points`: each `List<OfferEarningDto>` | |
| `EarningIdRequestDto` | `earningId` | |
| `EarningReceivedRequestDto` | `earningId`, `creditedTransactionId`, `creditedOn` | never counted twice (`rules.md` §2b) |
| `EarningAccountRequestDto` | `earningId`, `accountId` | |

## 12. People

| DTO | Fields | Rules |
|---|---|---|
| `PeopleOverviewDto` | `people: List<PersonDto>`, `splits: List<BillSplitDto>`, `suggestions` (transfers to link), `requests: List<LendRequestDto>` | |
| `PersonDto` | from `wealth_people` plus `owes`, `aliases`, `entries` | |
| `PersonSaveRequestDto` † | `personId` (empty = new), `name`, `kind`, `dueOn`, `annualRate`, `hidden`, `note` | |
| `PersonEntryRequestDto` † | `personId`, `direction` (lent, paid back), `amount`, `occurredOn`, `transactionId`, `note` | |
| `PersonEntryDto` | from `wealth_person_entries` | |
| `EntryMoveRequestDto` † | `entryId`, `personId` or `name` | |
| `EntryNoteRequestDto` † | `entryId`, `note` | |
| `SplitCreateRequestDto` † | `transactionId`, `total`, `mode` (equal or amounts), `people: List<{personId or name, amount}>`, `tax`, `taxPercent`, `note` | GST shared |
| `SplitIdRequestDto` † | `splitId` | |
| `BillSplitDto` | from `wealth_bill_splits` plus `shares` (`wealth_bill_split_shares`) | |
| `SharePaidRequestDto` † | `splitId`, `personId`, `occurredOn`, `note` | |
| `RecordStatusRequestDto` † | `personId`, `entryId` or `splitId`, `action` (write off, undo, remove) | |
| `PersonNameRequestDto` † | `personId`, `name`, `action` (add, remove) | |
| `PersonMergeRequestDto` † | `fromId`, `intoId` | |
| `ShareLinkRequestDto` † | `personId`, `enabled` | |
| `ShareLinkDto` | `url` (`/l/<token>`), `enabled` | the token is shown only to the owner |
| `LendDecisionRequestDto` † | `requestId`, `decision` (accept, decline), `accountId`, `amount`, `paidOn`, `addToBalance`, `closeLend` | |
| `LendRequestDto` | from `wealth_lend_requests` | |
| `RoundOffRequestDto` † | `personId`, `newAmount`, `alreadyBack`, `closedOn`, `note` | |
| `PersonRollupDto` | from `wealth_person_rollups` | |
| `CommentRequestDto` † | `entryId` or `shareId`, `text` | |
| `LendCommentDto` | from `wealth_lend_comments` | |
| `LendTokenRequestDto` | `token` | public: no sign-in |
| `LendViewDto` | `name`, `owes`, `entries`, `shares`, `openRequest` | the person's own summary only |
| `LendPaidRequestDto` | `token`, `amount`, `paidOn`, `method`, `note` | |

## 13. Uploads

| DTO | Fields | Rules |
|---|---|---|
| `UploadsOverviewDto` | `screenshots: List<ScreenshotDto>` (no images), `reading: boolean` (model available) | accounts come from ACC-01 |
| `ScreenshotDto` | from `wealth_upload_screenshots` without the image | |
| `SheetUploadRequestDto` | `password`, `transactions`, `accounts`, `lending`, `investments` (rows of the four sheets) | 500 transaction rows, 50 others; one bad row stops all |
| `SheetUploadResultDto` | per sheet: `saved`, `skipped` (already there); or the error with sheet and row | |
| `ScreenshotRequestDto` | `password`, `screenshot: {name, data (base64)}`, `accountId` | payments wait as pending |
| `ScreenshotResultDto` | `screenshot: ScreenshotDto`, `transactions: List<TransactionDto>` | |
| `EmailImportRequestDto` † | `messageId`, `outcome`, `transactions` | idempotent on `messageId` |
| `EmailImportResultDto` | `stored: boolean`, `transactions` | |
| `MessageIdsRequestDto` | `ids: List<String>` | |

## 14. Quality and jobs

| DTO | Fields | Rules |
|---|---|---|
| `DataQualityDto` | `issues: List<{issueId, type, detail, accepted}>`, `priceJumps`, `balanceReview` | |
| `IssueAcceptRequestDto` | `issueId`, `reason` (required) | kept, never deleted |
| `IssueAcceptanceDto` | from `wealth_data_quality_acceptances` | |
| `PriceRejectRequestDto` | `instrumentId`, `asOf`, `source`, `reason` | |
| `PriceChangeRequestDto` | `instrumentId`, `price`, `replaces: {asOf, source}`, `reason` | stored as an owner correction |
| `ReconcileDto` | `generatedAt`, per category: `v1`, `v2`, `difference` | |
| `JobsOverviewDto` | `jobs: List<{id, name, scheduleTime, scheduleFrequency, enabled, lastRun}>`, `queue` (counts), `schedulerActivity`, `backupConfigured` (names of missing settings only) | |
| `JobUpdateRequestDto` | `id`, `enabled`, `scheduleTime`, `scheduleFrequency` | |
| `JobRunDto` | from `wealth_scheduled_job_runs` | |

## 15. Advisor

| DTO | Fields | Rules |
|---|---|---|
| `AdvisorOverviewDto` | `report`, `run`, `runs`, `messages`, `bullBearCases`, `holdings`, `settings`, `researchHealth` | |
| `AdvisorReportRequestDto` | the agent's report payload (run, report JSON, messages, models, decision, bull and bear cases) | agent token only; shape read from `stock-advisor.js` when the module starts |
| `AdvisorReportSavedDto` | `saved`, `run`, `messageCount`, `bullBearCaseCount` | |
| `AdvisorSettingsDto` | from `wealth_stock_advisor_settings` | |
| `FreeRunRequestDto` | ticker and company (public identifiers only) | never a billable model |
| `DebateStartRequestDto` | tickers, options from the old start call | |
| `AdvisorRunDto` | from `wealth_stock_advisor_runs` | |
| `DebateProgressDto` | `run`, `messages`, `done` | |
| `DebateQueueDto` | queued and running items | |
| `AdvisorScheduleDto` | `enabled`, `time`, `frequency`, `timezone` (Asia/Kolkata), `lastExecution` | |
| `AdvisorScheduleRequestDto` | `enabled`, `time`, `frequency`, `timezone` | |
| `AiDataFilterRequestDto` | `run`, `q` (≤ 100), `ticker` (≤ 40), `provider` (≤ 60), `verification` (≤ 40), `sourceType` (≤ 60) | |
| `AiDataDto` | rows from the research and data-source tables | |
| `ApiUsageDto` | `day` (IST), `providers`, `audit`, `generatedAt` | from `wealth_api_audit` |
| `ProviderStatusDto` | per provider: `connected`, `missing` (names only), today's usage | |
| `ProviderRequestDto` | `provider` | |
| `ProviderKeyDto` | `provider`, `key` (masked), `enabled` | never the full key |
| `ProviderKeySaveRequestDto` | `provider`, `key`, `enabled`, `userAgent` | |
| `ProviderResearchRequestDto` | `provider`, `query`, `ticker` | |
| `ProviderResearchDto` | results, `cached` | |
| `FincruxKeysDto` | keys with `id`, `label`, `priority`, `enabled`, ticker sharding (masked) | |
| `FincruxKeyRequestDto` | `id` (update), `key`, `label`, `priority`, `enabled` | |

## 16. Count

About 150 DTOs over 13 modules, 5 of them built (customers). Each is created only when its module is built.
