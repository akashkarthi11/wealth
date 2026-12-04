# Entities

One BSS entity per table, generated from the same schema read as [tables.md](tables.md). Package `com.wealth.bss.common.model.entity`; every entity extends `GenericEntity` (design §3). Type mapping follows design D-3: `uuid` → `String`, `numeric` → `BigDecimal` (money is never `double`), `date` → `java.util.Date`, `timestamptz` → `java.sql.Timestamp`, `jsonb` → `String` read with Jackson. An entity is created only when its module is built; this list is the target, not code to generate in one go.

**Already built:** `WealthUserEntity` (id, email, role, sessionVersion, createdAt) and `WealthUserCredentialEntity` (adds passwordHash; used only for sign-in and password writes) on `wealth_users`.

| Module | Table | Entity |
|---|---|---|
| customers | `wealth_users` | `WealthUserEntity` |
| admin | `wealth_audit_log` | `WealthAuditLogEntity` |
| admin | `wealth_role_menus` | `WealthRoleMenuEntity` |
| admin | `wealth_snapshots` | `WealthSnapshotEntity` |
| accounts | `wealth_account_balances` | `WealthAccountBalanceEntity` |
| accounts | `wealth_account_split_balances` | `WealthAccountSplitBalanceEntity` |
| accounts | `wealth_account_split_moves` | `WealthAccountSplitMoveEntity` |
| accounts | `wealth_account_splits` | `WealthAccountSplitEntity` |
| accounts | `wealth_account_subtypes` | `WealthAccountSubtypeEntity` |
| accounts | `wealth_accounts` | `WealthAccountEntity` |
| accounts | `wealth_data_version` | `WealthDataVersionEntity` |
| transactions | `wealth_category_symbols` | `WealthCategorySymbolEntity` |
| transactions | `wealth_templates` | `WealthTemplateEntity` |
| transactions | `wealth_transactions` | `WealthTransactionEntity` |
| investments | `wealth_broker_ledger` | `WealthBrokerLedgerEntity` |
| investments | `wealth_holdings` | `WealthHoldingEntity` |
| investments | `wealth_instrument_prices` | `WealthInstrumentPriceEntity` |
| investments | `wealth_instruments` | `WealthInstrumentEntity` |
| investments | `wealth_investment_assets` | `WealthInvestmentAssetEntity` |
| investments | `wealth_market_prices` | `WealthMarketPriceEntity` |
| investments | `wealth_positions` | `WealthPositionEntity` |
| investments | `wealth_price_history` | `WealthPriceHistoryEntity` |
| interest | `wealth_interest_ledger` | `WealthInterestLedgerEntity` |
| interest | `wealth_interest_links` | `WealthInterestLinkEntity` |
| interest | `wealth_interest_products` | `WealthInterestProductEntity` |
| interest | `wealth_interest_rates` | `WealthInterestRateEntity` |
| interest | `wealth_interest_statements` | `WealthInterestStatementEntity` |
| obligations | `wealth_payment_occurrences` | `WealthPaymentOccurrenceEntity` |
| obligations | `wealth_planned_bills` | `WealthPlannedBillEntity` |
| obligations | `wealth_recurring_obligations` | `WealthRecurringObligationEntity` |
| obligations | `wealth_subscriptions` | `WealthSubscriptionEntity` |
| rewards | `wealth_account_offers` | `WealthAccountOfferEntity` |
| rewards | `wealth_offer_uses` | `WealthOfferUseEntity` |
| rewards | `wealth_reward_balances` | `WealthRewardBalanceEntity` |
| rewards | `wealth_reward_events` | `WealthRewardEventEntity` |
| rewards | `wealth_reward_programs` | `WealthRewardProgramEntity` |
| people | `wealth_bill_split_shares` | `WealthBillSplitShareEntity` |
| people | `wealth_bill_splits` | `WealthBillSplitEntity` |
| people | `wealth_lend_comments` | `WealthLendCommentEntity` |
| people | `wealth_lend_requests` | `WealthLendRequestEntity` |
| people | `wealth_people` | `WealthPeopleEntity` |
| people | `wealth_person_aliases` | `WealthPersonAliasEntity` |
| people | `wealth_person_entries` | `WealthPersonEntryEntity` |
| people | `wealth_person_rollups` | `WealthPersonRollupEntity` |
| uploads | `wealth_email_imports` | `WealthEmailImportEntity` |
| uploads | `wealth_upload_screenshots` | `WealthUploadScreenshotEntity` |
| quality | `wealth_data_quality_acceptances` | `WealthDataQualityAcceptanceEntity` |
| quality | `wealth_sync_issues` | `WealthSyncIssueEntity` |
| jobs | `wealth_job_queue` | `WealthJobQueueEntity` |
| jobs | `wealth_job_runs` | `WealthJobRunEntity` |
| jobs | `wealth_scheduled_job_runs` | `WealthScheduledJobRunEntity` |
| jobs | `wealth_scheduled_jobs` | `WealthScheduledJobEntity` |
| advisor | `wealth_api_audit` | `WealthApiAuditEntity` |
| advisor | `wealth_provider_api_keys` | `WealthProviderApiKeyEntity` |
| advisor | `wealth_stock_advisor_agent_outputs` | `WealthStockAdvisorAgentOutputEntity` |
| advisor | `wealth_stock_advisor_bull_bear_cases` | `WealthStockAdvisorBullBearCasEntity` |
| advisor | `wealth_stock_advisor_data_collection_runs` | `WealthStockAdvisorDataCollectionRunEntity` |
| advisor | `wealth_stock_advisor_data_sources` | `WealthStockAdvisorDataSourceEntity` |
| advisor | `wealth_stock_advisor_evaluations` | `WealthStockAdvisorEvaluationEntity` |
| advisor | `wealth_stock_advisor_messages` | `WealthStockAdvisorMessageEntity` |
| advisor | `wealth_stock_advisor_predictions` | `WealthStockAdvisorPredictionEntity` |
| advisor | `wealth_stock_advisor_reports` | `WealthStockAdvisorReportEntity` |
| advisor | `wealth_stock_advisor_research_sources` | `WealthStockAdvisorResearchSourceEntity` |
| advisor | `wealth_stock_advisor_run_jobs` | `WealthStockAdvisorRunJobEntity` |
| advisor | `wealth_stock_advisor_runs` | `WealthStockAdvisorRunEntity` |
| advisor | `wealth_stock_advisor_schedule_runs` | `WealthStockAdvisorScheduleRunEntity` |
| advisor | `wealth_stock_advisor_settings` | `WealthStockAdvisorSettingEntity` |
| system | `wealth_schema_migrations` | `WealthSchemaMigrationEntity` |

## Module: customers

### WealthUserEntity (`wealth_users`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `email` | String | `email` |
| `passwordHash` | String | `password_hash` |
| `role` | String | `role` |
| `createdAt` | Timestamp | `created_at` |
| `sessionVersion` | Integer | `session_version` |

## Module: admin

### WealthAuditLogEntity (`wealth_audit_log`)

| Field | Java type | Column |
|---|---|---|
| `id` | Long | `id` |
| `at` | Timestamp | `at` |
| `actor` | String | `actor` |
| `action` | String | `action` |
| `tableName` | String | `table_name` |
| `rowId` | String | `row_id` |
| `before` | String (JSON) | `before` |
| `after` | String (JSON) | `after` |

### WealthRoleMenuEntity (`wealth_role_menus`)

| Field | Java type | Column |
|---|---|---|
| `role` | String | `role` |
| `menus` | String[] | `menus` |
| `updatedAt` | Timestamp | `updated_at` |
| `updatedBy` | String | `updated_by` |

### WealthSnapshotEntity (`wealth_snapshots`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `sourceKey` | String | `source_key` |
| `sourceName` | String | `source_name` |
| `snapshotDate` | Date | `snapshot_date` |
| `payload` | String (JSON) | `payload` |
| `createdAt` | Timestamp | `created_at` |

## Module: accounts

### WealthAccountBalanceEntity (`wealth_account_balances`)

| Field | Java type | Column |
|---|---|---|
| `accountId` | String | `account_id` |
| `asOf` | Timestamp | `as_of` |
| `balance` | BigDecimal | `balance` |
| `status` | String | `status` |
| `sourceSnapshotId` | String | `source_snapshot_id` |
| `note` | String | `note` |
| `enteredBy` | String | `entered_by` |
| `confirmedAt` | Timestamp | `confirmed_at` |
| `confirmedBy` | String | `confirmed_by` |
| `rejectedAt` | Timestamp | `rejected_at` |
| `rejectedBy` | String | `rejected_by` |
| `rejectedReason` | String | `rejected_reason` |

### WealthAccountSplitBalanceEntity (`wealth_account_split_balances`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `splitId` | String | `split_id` |
| `asOf` | Timestamp | `as_of` |
| `balance` | BigDecimal | `balance` |
| `status` | String | `status` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |

### WealthAccountSplitMoveEntity (`wealth_account_split_moves`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `splitId` | String | `split_id` |
| `occurredAt` | Timestamp | `occurred_at` |
| `amount` | BigDecimal | `amount` |
| `transactionId` | String | `transaction_id` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |

### WealthAccountSplitEntity (`wealth_account_splits`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `accountId` | String | `account_id` |
| `splitKey` | String | `split_key` |
| `name` | String | `name` |
| `kind` | String | `kind` |
| `goalAmount` | BigDecimal | `goal_amount` |
| `purpose` | String | `purpose` |
| `sortOrder` | Integer | `sort_order` |
| `status` | String | `status` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthAccountSubtypeEntity (`wealth_account_subtypes`)

| Field | Java type | Column |
|---|---|---|
| `code` | String | `code` |
| `category` | String | `category` |
| `label` | String | `label` |
| `valuation` | String | `valuation` |
| `sortOrder` | Integer | `sort_order` |

### WealthAccountEntity (`wealth_accounts`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `accountKey` | String | `account_key` |
| `bankName` | String | `bank_name` |
| `accountName` | String | `account_name` |
| `accountType` | String | `account_type` |
| `maskedIdentifier` | String | `masked_identifier` |
| `currency` | String | `currency` |
| `currentBalance` | BigDecimal | `current_balance` |
| `balanceAsOf` | Timestamp | `balance_as_of` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `balanceStatus` | String | `balance_status` |
| `subtypeCode` | String | `subtype_code` |
| `status` | String | `status` |
| `fdPrincipal` | BigDecimal | `fd_principal` |
| `fdBookedOn` | Date | `fd_booked_on` |
| `fdMaturityOn` | Date | `fd_maturity_on` |
| `fdPayout` | String | `fd_payout` |
| `fdCompounding` | String | `fd_compounding` |

### WealthDataVersionEntity (`wealth_data_version`)

| Field | Java type | Column |
|---|---|---|
| `id` | Integer | `id` |
| `version` | Long | `version` |
| `changedAt` | Timestamp | `changed_at` |

## Module: transactions

### WealthCategorySymbolEntity (`wealth_category_symbols`)

| Field | Java type | Column |
|---|---|---|
| `userId` | String | `user_id` |
| `categoryKey` | String | `category_key` |
| `displaySymbol` | String | `display_symbol` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthTemplateEntity (`wealth_templates`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `templateKey` | String | `template_key` |
| `version` | Integer | `version` |
| `config` | String (JSON) | `config` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthTransactionEntity (`wealth_transactions`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `kind` | String | `kind` |
| `category` | String | `category` |
| `description` | String | `description` |
| `amount` | BigDecimal | `amount` |
| `account` | String | `account` |
| `occurredOn` | Date | `occurred_on` |
| `createdAt` | Timestamp | `created_at` |
| `accountId` | String | `account_id` |
| `externalRef` | String | `external_ref` |
| `duplicateOf` | String | `duplicate_of` |
| `duplicateMarkedAt` | Timestamp | `duplicate_marked_at` |
| `reviewStatus` | String | `review_status` |
| `reviewedAt` | Timestamp | `reviewed_at` |
| `appliedBalanceAsOf` | Timestamp | `applied_balance_as_of` |

## Module: investments

### WealthBrokerLedgerEntity (`wealth_broker_ledger`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `accountId` | String | `account_id` |
| `broker` | String | `broker` |
| `ledger` | String | `ledger` |
| `entryDate` | Date | `entry_date` |
| `entryType` | String | `entry_type` |
| `kind` | String | `kind` |
| `segment` | String | `segment` |
| `voucher` | String | `voucher` |
| `debit` | BigDecimal | `debit` |
| `credit` | BigDecimal | `credit` |
| `runningBalance` | BigDecimal | `running_balance` |
| `matchedTransactionId` | String | `matched_transaction_id` |
| `source` | String | `source` |
| `createdAt` | Timestamp | `created_at` |

### WealthHoldingEntity (`wealth_holdings`)

| Field | Java type | Column |
|---|---|---|
| `accountId` | String | `account_id` |
| `instrumentId` | String | `instrument_id` |
| `quantity` | BigDecimal | `quantity` |
| `investedValue` | BigDecimal | `invested_value` |
| `asOf` | Timestamp | `as_of` |
| `sourceSnapshotId` | String | `source_snapshot_id` |
| `status` | String | `status` |
| `closedAt` | Timestamp | `closed_at` |
| `legacyPositionId` | String | `legacy_position_id` |

### WealthInstrumentPriceEntity (`wealth_instrument_prices`)

| Field | Java type | Column |
|---|---|---|
| `instrumentId` | String | `instrument_id` |
| `asOf` | Timestamp | `as_of` |
| `source` | String | `source` |
| `price` | BigDecimal | `price` |
| `fxToInr` | BigDecimal | `fx_to_inr` |
| `fetchedAt` | Timestamp | `fetched_at` |
| `rejectedAt` | Timestamp | `rejected_at` |
| `rejectedBy` | String | `rejected_by` |
| `rejectedReason` | String | `rejected_reason` |

### WealthInstrumentEntity (`wealth_instruments`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `assetClass` | String | `asset_class` |
| `symbol` | String | `symbol` |
| `name` | String | `name` |
| `currency` | String | `currency` |
| `unit` | String | `unit` |
| `priceSource` | String | `price_source` |
| `priceSourceSymbol` | String | `price_source_symbol` |
| `priceHoldReason` | String | `price_hold_reason` |

### WealthInvestmentAssetEntity (`wealth_investment_assets`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `positionId` | String | `position_id` |
| `assetClass` | String | `asset_class` |
| `symbol` | String | `symbol` |
| `displayName` | String | `display_name` |
| `quantityUnit` | String | `quantity_unit` |
| `priceCurrency` | String | `price_currency` |
| `priceSource` | String | `price_source` |
| `priceSourceSymbol` | String | `price_source_symbol` |
| `pricingStatus` | String | `pricing_status` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthMarketPriceEntity (`wealth_market_prices`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `assetId` | String | `asset_id` |
| `userId` | String | `user_id` |
| `unitPrice` | BigDecimal | `unit_price` |
| `currency` | String | `currency` |
| `source` | String | `source` |
| `sourceTimestamp` | Timestamp | `source_timestamp` |
| `fetchedAt` | Timestamp | `fetched_at` |
| `status` | String | `status` |
| `metadata` | String (JSON) | `metadata` |

### WealthPositionEntity (`wealth_positions`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `category` | String | `category` |
| `institutionName` | String | `institution_name` |
| `platformName` | String | `platform_name` |
| `recordType` | String | `record_type` |
| `name` | String | `name` |
| `ticker` | String | `ticker` |
| `currency` | String | `currency` |
| `quantity` | BigDecimal | `quantity` |
| `currentValue` | BigDecimal | `current_value` |
| `investedValue` | BigDecimal | `invested_value` |
| `balanceAsOf` | Timestamp | `balance_as_of` |
| `sourceSnapshotId` | String | `source_snapshot_id` |
| `sourceKey` | String | `source_key` |
| `metadata` | String (JSON) | `metadata` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthPriceHistoryEntity (`wealth_price_history`)

| Field | Java type | Column |
|---|---|---|
| `id` | Long | `id` |
| `assetId` | String | `asset_id` |
| `userId` | String | `user_id` |
| `unitPrice` | BigDecimal | `unit_price` |
| `currency` | String | `currency` |
| `source` | String | `source` |
| `sourceTimestamp` | Timestamp | `source_timestamp` |
| `recordedAt` | Timestamp | `recorded_at` |
| `metadata` | String (JSON) | `metadata` |

## Module: interest

### WealthInterestLedgerEntity (`wealth_interest_ledger`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `provider` | String | `provider` |
| `productKey` | String | `product_key` |
| `accountKey` | String | `account_key` |
| `partitionKey` | String | `partition_key` |
| `accrualDate` | Date | `accrual_date` |
| `principal` | BigDecimal | `principal` |
| `annualRate` | BigDecimal | `annual_rate` |
| `dayCount` | Integer | `day_count` |
| `interestAmount` | BigDecimal | `interest_amount` |
| `entryType` | String | `entry_type` |
| `revision` | Integer | `revision` |
| `supersedesId` | String | `supersedes_id` |
| `sourceRateId` | String | `source_rate_id` |
| `sourceUrl` | String | `source_url` |
| `calculationStatus` | String | `calculation_status` |
| `transactionId` | String | `transaction_id` |
| `createdAt` | Timestamp | `created_at` |
| `notes` | String | `notes` |
| `productId` | String | `product_id` |
| `accountId` | String | `account_id` |

### WealthInterestLinkEntity (`wealth_interest_links`)

| Field | Java type | Column |
|---|---|---|
| `accountId` | String | `account_id` |
| `productId` | String | `product_id` |
| `partitionKey` | String | `partition_key` |
| `createdAt` | Timestamp | `created_at` |
| `creditFrequency` | String | `credit_frequency` |
| `creditAnchor` | Date | `credit_anchor` |
| `balanceMaxAgeDays` | Short | `balance_max_age_days` |
| `paused` | Boolean | `paused` |
| `recordMode` | String | `record_mode` |
| `payoutAccountId` | String | `payout_account_id` |

### WealthInterestProductEntity (`wealth_interest_products`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `productKey` | String | `product_key` |
| `provider` | String | `provider` |
| `createdAt` | Timestamp | `created_at` |
| `creditFrequency` | String | `credit_frequency` |
| `userId` | String | `user_id` |

### WealthInterestRateEntity (`wealth_interest_rates`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `provider` | String | `provider` |
| `productKey` | String | `product_key` |
| `annualRate` | BigDecimal | `annual_rate` |
| `effectiveFrom` | Date | `effective_from` |
| `effectiveTo` | Date | `effective_to` |
| `sourceUrl` | String | `source_url` |
| `sourceCheckedAt` | Timestamp | `source_checked_at` |
| `recordedAt` | Timestamp | `recorded_at` |
| `recordedBy` | String | `recorded_by` |
| `notes` | String | `notes` |
| `productId` | String | `product_id` |
| `evidence` | String | `evidence` |

### WealthInterestStatementEntity (`wealth_interest_statements`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `provider` | String | `provider` |
| `productKey` | String | `product_key` |
| `periodStart` | Date | `period_start` |
| `periodEnd` | Date | `period_end` |
| `statementTotal` | BigDecimal | `statement_total` |
| `currency` | String | `currency` |
| `statementLabel` | String | `statement_label` |
| `dailyBreakdown` | String (JSON) | `daily_breakdown` |
| `sourceType` | String | `source_type` |
| `sourceFiles` | String (JSON) | `source_files` |
| `capturedAt` | Timestamp | `captured_at` |
| `notes` | String | `notes` |
| `createdAt` | Timestamp | `created_at` |
| `productId` | String | `product_id` |

## Module: obligations

### WealthPaymentOccurrenceEntity (`wealth_payment_occurrences`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `obligationId` | String | `obligation_id` |
| `dueDate` | Date | `due_date` |
| `expectedAmount` | BigDecimal | `expected_amount` |
| `actualAmount` | BigDecimal | `actual_amount` |
| `status` | String | `status` |
| `transactionId` | String | `transaction_id` |
| `sourceRecordId` | String | `source_record_id` |
| `paidAt` | Timestamp | `paid_at` |
| `notes` | String | `notes` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `plannedBillId` | String | `planned_bill_id` |

### WealthPlannedBillEntity (`wealth_planned_bills`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `title` | String | `title` |
| `amount` | BigDecimal | `amount` |
| `dueDate` | Date | `due_date` |
| `category` | String | `category` |
| `accountId` | String | `account_id` |
| `payee` | String | `payee` |
| `referenceMasked` | String | `reference_masked` |
| `recurrence` | String | `recurrence` |
| `status` | String | `status` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `billKey` | String | `bill_key` |
| `obligationId` | String | `obligation_id` |

### WealthRecurringObligationEntity (`wealth_recurring_obligations`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `obligationKey` | String | `obligation_key` |
| `title` | String | `title` |
| `obligationType` | String | `obligation_type` |
| `expectedAmount` | BigDecimal | `expected_amount` |
| `amountType` | String | `amount_type` |
| `frequency` | String | `frequency` |
| `startDate` | Date | `start_date` |
| `nextDueDate` | Date | `next_due_date` |
| `endDate` | Date | `end_date` |
| `accountId` | String | `account_id` |
| `mandateId` | String | `mandate_id` |
| `sourceType` | String | `source_type` |
| `sourceRecordId` | String | `source_record_id` |
| `status` | String | `status` |
| `notes` | String | `notes` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthSubscriptionEntity (`wealth_subscriptions`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `providerKey` | String | `provider_key` |
| `providerName` | String | `provider_name` |
| `mandateKey` | String | `mandate_key` |
| `amount` | BigDecimal | `amount` |
| `amountType` | String | `amount_type` |
| `frequency` | String | `frequency` |
| `sourceAccountId` | String | `source_account_id` |
| `merchantId` | String | `merchant_id` |
| `status` | String | `status` |
| `nextDueDate` | Date | `next_due_date` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `obligationId` | String | `obligation_id` |

## Module: rewards

### WealthAccountOfferEntity (`wealth_account_offers`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `accountId` | String | `account_id` |
| `title` | String | `title` |
| `merchants` | String[] | `merchants` |
| `paymentMode` | String | `payment_mode` |
| `weekdays` | String[] | `weekdays` |
| `couponCode` | String | `coupon_code` |
| `benefitType` | String | `benefit_type` |
| `benefitValue` | BigDecimal | `benefit_value` |
| `maxBenefit` | BigDecimal | `max_benefit` |
| `minSpend` | BigDecimal | `min_spend` |
| `rewardUnit` | String | `reward_unit` |
| `frequency` | String | `frequency` |
| `maxUses` | Integer | `max_uses` |
| `period` | String | `period` |
| `cycleDay` | Short | `cycle_day` |
| `periodMaxUses` | Integer | `period_max_uses` |
| `periodMaxBenefit` | BigDecimal | `period_max_benefit` |
| `validFrom` | Date | `valid_from` |
| `validTo` | Date | `valid_to` |
| `active` | Boolean | `active` |
| `verifyStatus` | String | `verify_status` |
| `sourceUrl` | String | `source_url` |
| `notes` | String | `notes` |
| `lastCheckedOn` | Date | `last_checked_on` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `maxSpend` | BigDecimal | `max_spend` |
| `blockAmount` | BigDecimal | `block_amount` |
| `programId` | String | `program_id` |
| `applyMode` | String | `apply_mode` |
| `exclusiveGroup` | String | `exclusive_group` |
| `preset` | String | `preset` |
| `receiveAccountId` | String | `receive_account_id` |
| `creditTiming` | String | `credit_timing` |

### WealthOfferUseEntity (`wealth_offer_uses`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `offerId` | String | `offer_id` |
| `transactionId` | String | `transaction_id` |
| `usedOn` | Date | `used_on` |
| `benefit` | BigDecimal | `benefit` |
| `createdAt` | Timestamp | `created_at` |
| `title` | String | `title` |
| `kind` | String | `kind` |
| `units` | BigDecimal | `units` |
| `programId` | String | `program_id` |
| `percent` | BigDecimal | `percent` |
| `status` | String | `status` |
| `creditedTransactionId` | String | `credited_transaction_id` |
| `creditedOn` | Date | `credited_on` |
| `updatedAt` | Timestamp | `updated_at` |
| `receiveAccountId` | String | `receive_account_id` |

### WealthRewardBalanceEntity (`wealth_reward_balances`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `programId` | String | `program_id` |
| `asOf` | Timestamp | `as_of` |
| `units` | BigDecimal | `units` |
| `status` | String | `status` |
| `expiresOn` | Date | `expires_on` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |

### WealthRewardEventEntity (`wealth_reward_events`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `programId` | String | `program_id` |
| `occurredOn` | Date | `occurred_on` |
| `kind` | String | `kind` |
| `units` | BigDecimal | `units` |
| `inrValue` | BigDecimal | `inr_value` |
| `transactionId` | String | `transaction_id` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |

### WealthRewardProgramEntity (`wealth_reward_programs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `programKey` | String | `program_key` |
| `provider` | String | `provider` |
| `name` | String | `name` |
| `unit` | String | `unit` |
| `accountId` | String | `account_id` |
| `inrPerUnit` | BigDecimal | `inr_per_unit` |
| `rateSource` | String | `rate_source` |
| `rateAsOf` | Date | `rate_as_of` |
| `minRedeem` | BigDecimal | `min_redeem` |
| `redeemNote` | String | `redeem_note` |
| `expiryNote` | String | `expiry_note` |
| `cashMatch` | String | `cash_match` |
| `status` | String | `status` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `scheme` | String (JSON) | `scheme` |
| `cashAnyAccount` | Boolean | `cash_any_account` |

## Module: people

### WealthBillSplitShareEntity (`wealth_bill_split_shares`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `splitId` | String | `split_id` |
| `personId` | String | `person_id` |
| `base` | BigDecimal | `base` |
| `tax` | BigDecimal | `tax` |
| `amount` | BigDecimal | `amount` |
| `rollupId` | String | `rollup_id` |
| `status` | String | `status` |
| `statusAt` | Timestamp | `status_at` |

### WealthBillSplitEntity (`wealth_bill_splits`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `transactionId` | String | `transaction_id` |
| `title` | String | `title` |
| `occurredOn` | Date | `occurred_on` |
| `total` | BigDecimal | `total` |
| `tax` | BigDecimal | `tax` |
| `mode` | String | `mode` |
| `status` | String | `status` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthLendCommentEntity (`wealth_lend_comments`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `personId` | String | `person_id` |
| `entryId` | String | `entry_id` |
| `shareId` | String | `share_id` |
| `author` | String | `author` |
| `body` | String | `body` |
| `createdAt` | Timestamp | `created_at` |

### WealthLendRequestEntity (`wealth_lend_requests`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `personId` | String | `person_id` |
| `amount` | BigDecimal | `amount` |
| `paidOn` | Date | `paid_on` |
| `method` | String | `method` |
| `note` | String | `note` |
| `status` | String | `status` |
| `createdAt` | Timestamp | `created_at` |
| `decidedAt` | Timestamp | `decided_at` |
| `acceptedAmount` | BigDecimal | `accepted_amount` |
| `accountId` | String | `account_id` |
| `transactionId` | String | `transaction_id` |
| `balanceAdded` | Boolean | `balance_added` |
| `closedLend` | Boolean | `closed_lend` |

### WealthPeopleEntity (`wealth_people`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `name` | String | `name` |
| `kind` | String | `kind` |
| `dueOn` | Date | `due_on` |
| `annualRate` | BigDecimal | `annual_rate` |
| `status` | String | `status` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `shareTokenHash` | String | `share_token_hash` |
| `shareCreatedAt` | Timestamp | `share_created_at` |
| `hidden` | Boolean | `hidden` |

### WealthPersonAliasEntity (`wealth_person_aliases`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `personId` | String | `person_id` |
| `alias` | String | `alias` |
| `aliasKey` | String | `alias_key` |
| `createdAt` | Timestamp | `created_at` |

### WealthPersonEntryEntity (`wealth_person_entries`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `personId` | String | `person_id` |
| `direction` | String | `direction` |
| `amount` | BigDecimal | `amount` |
| `occurredOn` | Date | `occurred_on` |
| `transactionId` | String | `transaction_id` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |
| `splitId` | String | `split_id` |
| `rollupId` | String | `rollup_id` |
| `rollupRef` | String | `rollup_ref` |
| `status` | String | `status` |
| `statusAt` | Timestamp | `status_at` |

### WealthPersonRollupEntity (`wealth_person_rollups`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `personId` | String | `person_id` |
| `closedOn` | Date | `closed_on` |
| `totalOwed` | BigDecimal | `total_owed` |
| `alreadyBack` | BigDecimal | `already_back` |
| `newAmount` | BigDecimal | `new_amount` |
| `closedItems` | Integer | `closed_items` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |

## Module: uploads

### WealthEmailImportEntity (`wealth_email_imports`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `provider` | String | `provider` |
| `messageId` | String | `message_id` |
| `transactionId` | String | `transaction_id` |
| `importStatus` | String | `import_status` |
| `createdAt` | Timestamp | `created_at` |

### WealthUploadScreenshotEntity (`wealth_upload_screenshots`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `fileName` | String | `file_name` |
| `mimeType` | String | `mime_type` |
| `sizeBytes` | Integer | `size_bytes` |
| `fingerprint` | String | `fingerprint` |
| `image` | byte[] | `image` |
| `status` | String | `status` |
| `found` | Integer | `found` |
| `note` | String | `note` |
| `createdAt` | Timestamp | `created_at` |
| `readAt` | Timestamp | `read_at` |

## Module: quality

### WealthDataQualityAcceptanceEntity (`wealth_data_quality_acceptances`)

| Field | Java type | Column |
|---|---|---|
| `userId` | String | `user_id` |
| `issueId` | String | `issue_id` |
| `reason` | String | `reason` |
| `acceptedAt` | Timestamp | `accepted_at` |

### WealthSyncIssueEntity (`wealth_sync_issues`)

| Field | Java type | Column |
|---|---|---|
| `id` | Long | `id` |
| `occurredAt` | Timestamp | `occurred_at` |
| `sourceTable` | String | `source_table` |
| `sourceId` | String | `source_id` |
| `message` | String | `message` |

## Module: jobs

### WealthJobQueueEntity (`wealth_job_queue`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `jobId` | String | `job_id` |
| `jobRunId` | String | `job_run_id` |
| `handlerKey` | String | `handler_key` |
| `task` | String | `task` |
| `payload` | String (JSON) | `payload` |
| `priority` | Integer | `priority` |
| `minBudgetMs` | Integer | `min_budget_ms` |
| `status` | String | `status` |
| `attempts` | Integer | `attempts` |
| `maxAttempts` | Integer | `max_attempts` |
| `availableAt` | Timestamp | `available_at` |
| `lockedUntil` | Timestamp | `locked_until` |
| `startedAt` | Timestamp | `started_at` |
| `finishedAt` | Timestamp | `finished_at` |
| `result` | String (JSON) | `result` |
| `error` | String | `error` |
| `createdAt` | Timestamp | `created_at` |

### WealthJobRunEntity (`wealth_job_runs`)

| Field | Java type | Column |
|---|---|---|
| `id` | Long | `id` |
| `job` | String | `job` |
| `startedAt` | Timestamp | `started_at` |
| `finishedAt` | Timestamp | `finished_at` |
| `status` | String | `status` |
| `summary` | String (JSON) | `summary` |

### WealthScheduledJobRunEntity (`wealth_scheduled_job_runs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `jobId` | String | `job_id` |
| `triggerType` | String | `trigger_type` |
| `status` | String | `status` |
| `startedAt` | Timestamp | `started_at` |
| `finishedAt` | Timestamp | `finished_at` |
| `httpStatus` | Integer | `http_status` |
| `result` | String (JSON) | `result` |
| `error` | String | `error` |
| `createdAt` | Timestamp | `created_at` |

### WealthScheduledJobEntity (`wealth_scheduled_jobs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `jobKey` | String | `job_key` |
| `name` | String | `name` |
| `description` | String | `description` |
| `handlerKey` | String | `handler_key` |
| `enabled` | Boolean | `enabled` |
| `scheduleTime` | String (time) | `schedule_time` |
| `scheduleFrequency` | String | `schedule_frequency` |
| `timezone` | String | `timezone` |
| `nextRunAt` | Timestamp | `next_run_at` |
| `lastRunAt` | Timestamp | `last_run_at` |
| `lastStatus` | String | `last_status` |
| `lastError` | String | `last_error` |
| `lockedUntil` | Timestamp | `locked_until` |
| `lockToken` | String | `lock_token` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

## Module: advisor

### WealthApiAuditEntity (`wealth_api_audit`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `provider` | String | `provider` |
| `endpoint` | String | `endpoint` |
| `ticker` | String | `ticker` |
| `httpStatus` | Integer | `http_status` |
| `ok` | Boolean | `ok` |
| `durationMs` | Integer | `duration_ms` |
| `bytes` | Integer | `bytes` |
| `responseKeys` | String[] | `response_keys` |
| `dataKeys` | String[] | `data_keys` |
| `sectionCounts` | String (JSON) | `section_counts` |
| `sample` | String (JSON) | `sample` |
| `usable` | Boolean | `usable` |
| `error` | String | `error` |
| `createdAt` | Timestamp | `created_at` |

### WealthProviderApiKeyEntity (`wealth_provider_api_keys`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `provider` | String | `provider` |
| `label` | String | `label` |
| `encryptedKey` | String | `encrypted_key` |
| `keyIv` | String | `key_iv` |
| `keyTag` | String | `key_tag` |
| `keyFingerprint` | String | `key_fingerprint` |
| `priority` | Integer | `priority` |
| `enabled` | Boolean | `enabled` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `userAgent` | String | `user_agent` |
| `assignedTickers` | String[] | `assigned_tickers` |

### WealthStockAdvisorAgentOutputEntity (`wealth_stock_advisor_agent_outputs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `runId` | String | `run_id` |
| `ticker` | String | `ticker` |
| `agentKey` | String | `agent_key` |
| `stage` | String | `stage` |
| `roundNo` | Integer | `round_no` |
| `provider` | String | `provider` |
| `model` | String | `model` |
| `status` | String | `status` |
| `output` | String (JSON) | `output` |
| `inputHash` | String | `input_hash` |
| `promptTokens` | Integer | `prompt_tokens` |
| `completionTokens` | Integer | `completion_tokens` |
| `estimatedCostUsd` | BigDecimal | `estimated_cost_usd` |
| `startedAt` | Timestamp | `started_at` |
| `completedAt` | Timestamp | `completed_at` |
| `createdAt` | Timestamp | `created_at` |

### WealthStockAdvisorBullBearCasEntity (`wealth_stock_advisor_bull_bear_cases`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `runId` | String | `run_id` |
| `ticker` | String | `ticker` |
| `stockName` | String | `stock_name` |
| `exchange` | String | `exchange` |
| `side` | String | `side` |
| `agentKey` | String | `agent_key` |
| `agentName` | String | `agent_name` |
| `thesis` | String | `thesis` |
| `keyPoints` | String (JSON) | `key_points` |
| `fundamentalEvidence` | String (JSON) | `fundamental_evidence` |
| `technicalEvidence` | String (JSON) | `technical_evidence` |
| `valuation` | String (JSON) | `valuation` |
| `catalysts` | String (JSON) | `catalysts` |
| `risks` | String (JSON) | `risks` |
| `sources` | String (JSON) | `sources` |
| `confidence` | BigDecimal | `confidence` |
| `targetPrice` | BigDecimal | `target_price` |
| `timeHorizon` | String | `time_horizon` |
| `verdict` | String | `verdict` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthStockAdvisorDataCollectionRunEntity (`wealth_stock_advisor_data_collection_runs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `startedAt` | Timestamp | `started_at` |
| `finishedAt` | Timestamp | `finished_at` |
| `status` | String | `status` |
| `summary` | String (JSON) | `summary` |
| `error` | String | `error` |

### WealthStockAdvisorDataSourceEntity (`wealth_stock_advisor_data_sources`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `runId` | String | `run_id` |
| `instrumentId` | String | `instrument_id` |
| `ticker` | String | `ticker` |
| `assetType` | String | `asset_type` |
| `sourceType` | String | `source_type` |
| `title` | String | `title` |
| `url` | String | `url` |
| `publisher` | String | `publisher` |
| `publishedAt` | Timestamp | `published_at` |
| `retrievedAt` | Timestamp | `retrieved_at` |
| `excerpt` | String | `excerpt` |
| `evidence` | String (JSON) | `evidence` |
| `verificationStatus` | String | `verification_status` |
| `createdAt` | Timestamp | `created_at` |

### WealthStockAdvisorEvaluationEntity (`wealth_stock_advisor_evaluations`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `predictionId` | String | `prediction_id` |
| `evaluatedAt` | Timestamp | `evaluated_at` |
| `observedPrice` | BigDecimal | `observed_price` |
| `benchmarkReturnPct` | BigDecimal | `benchmark_return_pct` |
| `stockReturnPct` | BigDecimal | `stock_return_pct` |
| `excessReturnPct` | BigDecimal | `excess_return_pct` |
| `outcome` | String | `outcome` |
| `notes` | String | `notes` |

### WealthStockAdvisorMessageEntity (`wealth_stock_advisor_messages`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `runId` | String | `run_id` |
| `sequenceNo` | Integer | `sequence_no` |
| `roundNo` | Integer | `round_no` |
| `speaker` | String | `speaker` |
| `agentKey` | String | `agent_key` |
| `messageType` | String | `message_type` |
| `content` | String | `content` |
| `metadata` | String (JSON) | `metadata` |
| `createdAt` | Timestamp | `created_at` |
| `summary` | String | `summary` |
| `ticker` | String | `ticker` |
| `assetType` | String | `asset_type` |
| `evidenceRefs` | String (JSON) | `evidence_refs` |
| `idempotencyKey` | String | `idempotency_key` |

### WealthStockAdvisorPredictionEntity (`wealth_stock_advisor_predictions`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `runId` | String | `run_id` |
| `ticker` | String | `ticker` |
| `action` | String | `action` |
| `asOf` | Timestamp | `as_of` |
| `referencePrice` | BigDecimal | `reference_price` |
| `targetPrice` | BigDecimal | `target_price` |
| `horizonDays` | Integer | `horizon_days` |
| `benchmark` | String | `benchmark` |
| `thesisHash` | String | `thesis_hash` |
| `createdAt` | Timestamp | `created_at` |

### WealthStockAdvisorReportEntity (`wealth_stock_advisor_reports`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `runAt` | Timestamp | `run_at` |
| `reportText` | String | `report_text` |
| `reportJson` | String (JSON) | `report_json` |
| `createdAt` | Timestamp | `created_at` |
| `runId` | String | `run_id` |

### WealthStockAdvisorResearchSourceEntity (`wealth_stock_advisor_research_sources`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `runId` | String | `run_id` |
| `ticker` | String | `ticker` |
| `sourceType` | String | `source_type` |
| `title` | String | `title` |
| `url` | String | `url` |
| `publisher` | String | `publisher` |
| `publishedAt` | Timestamp | `published_at` |
| `retrievedAt` | Timestamp | `retrieved_at` |
| `excerpt` | String | `excerpt` |
| `evidence` | String (JSON) | `evidence` |
| `verificationStatus` | String | `verification_status` |
| `createdAt` | Timestamp | `created_at` |

### WealthStockAdvisorRunJobEntity (`wealth_stock_advisor_run_jobs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `runId` | String | `run_id` |
| `stage` | String | `stage` |
| `status` | String | `status` |
| `attempts` | Integer | `attempts` |
| `maxAttempts` | Integer | `max_attempts` |
| `availableAt` | Timestamp | `available_at` |
| `lockedAt` | Timestamp | `locked_at` |
| `completedAt` | Timestamp | `completed_at` |
| `lastError` | String | `last_error` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |
| `stepNo` | Integer | `step_no` |
| `stepAttempts` | Integer | `step_attempts` |
| `idempotencyKey` | String | `idempotency_key` |
| `payload` | String (JSON) | `payload` |
| `leaseOwner` | String | `lease_owner` |

### WealthStockAdvisorRunEntity (`wealth_stock_advisor_runs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `runKey` | String | `run_key` |
| `runAt` | Timestamp | `run_at` |
| `status` | String | `status` |
| `agentCount` | Integer | `agent_count` |
| `createdAt` | Timestamp | `created_at` |
| `ticker` | String | `ticker` |
| `stockName` | String | `stock_name` |
| `assetType` | String | `asset_type` |
| `idempotencyKey` | String | `idempotency_key` |
| `nextStep` | Integer | `next_step` |
| `totalSteps` | Integer | `total_steps` |
| `lastCompletedRound` | Integer | `last_completed_round` |
| `lastCompletedSpeaker` | String | `last_completed_speaker` |
| `progressJson` | String (JSON) | `progress_json` |
| `lastError` | String | `last_error` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthStockAdvisorScheduleRunEntity (`wealth_stock_advisor_schedule_runs`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `userId` | String | `user_id` |
| `executionKey` | String | `execution_key` |
| `runType` | String | `run_type` |
| `scheduledDate` | Date | `scheduled_date` |
| `scheduledFor` | Timestamp | `scheduled_for` |
| `startedAt` | Timestamp | `started_at` |
| `finishedAt` | Timestamp | `finished_at` |
| `status` | String | `status` |
| `attemptCount` | Integer | `attempt_count` |
| `tickersTotal` | Integer | `tickers_total` |
| `tickersSubmitted` | Integer | `tickers_submitted` |
| `tickersFailed` | Integer | `tickers_failed` |
| `resultJson` | String (JSON) | `result_json` |
| `lastError` | String | `last_error` |
| `createdAt` | Timestamp | `created_at` |
| `updatedAt` | Timestamp | `updated_at` |

### WealthStockAdvisorSettingEntity (`wealth_stock_advisor_settings`)

| Field | Java type | Column |
|---|---|---|
| `userId` | String | `user_id` |
| `enabled` | Boolean | `enabled` |
| `mode` | String | `mode` |
| `selectedTickers` | String (JSON) | `selected_tickers` |
| `scheduleTimezone` | String | `schedule_timezone` |
| `scheduleTime` | String | `schedule_time` |
| `lastRunAt` | Timestamp | `last_run_at` |
| `nextRunAt` | Timestamp | `next_run_at` |
| `lastStatus` | String | `last_status` |
| `lastError` | String | `last_error` |
| `updatedAt` | Timestamp | `updated_at` |
| `scheduleFrequency` | String | `schedule_frequency` |
| `lastSuccessAt` | Timestamp | `last_success_at` |
| `lastScheduledDate` | Date | `last_scheduled_date` |

## Module: system

### WealthSchemaMigrationEntity (`wealth_schema_migrations`)

| Field | Java type | Column |
|---|---|---|
| `id` | String | `id` |
| `checksum` | String | `checksum` |
| `appliedAt` | Timestamp | `applied_at` |

