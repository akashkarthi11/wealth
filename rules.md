# Assistant Operating Rules — Wealth Project

This file contains the user's instructions to the AI assistant. Read and follow it before every Wealth database, ledger, portfolio, code, migration, or deployment task. These are operating instructions for the assistant, not merely application documentation.

## 1. Transaction recording — strict database boundary
- When adding a transaction, insert it into `wealth_transactions` only.
- Do not change `wealth_accounts` while recording a transaction.
- Do not insert, update, or delete rows in `wealth_account_balances` while recording a transaction.
- Do not automatically deduct transaction amounts from account balances or recalculate balances as a side effect.
- Check for an existing transaction/reference before inserting; do not create duplicates.
- Preserve the correct user, transaction kind, category, description, amount, account label/account_id when known, occurrence date, and external reference when available.
- Verify the inserted transaction by its external reference or ID and report the result.

## 2. Balance updates
- Do not update balances as part of transaction insertion.
- Only update a balance when the user explicitly requests it or a specific authorized workflow requires it.
- Use `verified` only when supported by a bank screenshot, bank statement, or equivalent direct bank evidence.
- **Change 2026-11-14:** a balance you write from a screenshot (Bearer ingest) is stored by the app as `reported`, not `verified`, even if you send `verified`. It waits in Data quality for the owner to Confirm or Reject. Do not try to work around this. Interest still starts from it until it is rejected.
- **Change 2026-11-14:** new transactions are saved as `pending`. The owner accepts them in the app (Transactions, "Waiting for review"); accepting writes the new balance on the account. You still must not change balances when inserting transactions.
- **Change 2026-12-01 (owner):** the app (BSS) now writes an `estimated` row to `wealth_account_balances` (`entered_by` 'transactions', note `Transaction added [txn:<id>]`) whenever a transaction is saved, deleted, dismissed or given an account through the app; a delete or dismissal writes the reverse. This is the app's own behaviour. It does not change what you do: inserting a transaction directly into `wealth_transactions` still must not touch balances (the app counts such a row from the newest balance until a row is written for it).
- Use `stale` for an estimate, including a calculated balance based on an earlier balance and later transactions.
- Never use `pending_reconciliation`.
- Never describe an estimate as verified. Preserve the evidence timestamp and explain the estimate where the schema supports a note.

## 2a. Interest — never record it from screenshots
- Screenshots (Slice, Atom, bank apps) show interest as a **full / running total** ("interest earned this month", "November savings interest", "₹X interest earned yesterday").
- **Do not save any interest from a screenshot into the database** — no income transaction, no interest row, no balance change for it.
- Interest is handled by the app's own nightly interest task (it calculates and records it every night). Saving it again from a screenshot double-counts it.
- If a screenshot shows only interest, there is nothing to record. If it also shows other transactions, record only those.
- **This applies to every task, not only screenshots.** Interest is written ONLY by the app's nightly job (Vercel cron
  `/api/nightly`, 01:30 IST). ChatGPT / agents must NOT insert or update: interest income transactions, "daily interest credit"
  rows, `wealth_interest_ledger` rows, or interest statements. The nightly job keeps exactly one "interest this month" income
  row per account (Slice Savings, Atom) and updates that same row every night; a new row starts each month.
- If an older scheduled prompt has an "interest accrual" or "interest credit" step, skip it — report only.
- The current scheduled-task prompts are in [`task.md`](task.md) (daily check). Use those, not older copies.

## 2b. Offers and cashback — the app works out the expectation, you record only what really arrived
- The owner keeps the offers of each account in the app (Account offers, or "+ Add offer" on the Rewards page). When the owner accepts a payment, the app applies the offers that match it by itself: cashback is stored as **expected** on that payment, points are counted against their reward program.
- **Never** create an income transaction, a reward event or a balance for an expected cashback or for points an offer should earn. That would count the same money twice.
- When the real cashback credit arrives (statement, e-mail, screenshot), record it as an income transaction on the account that received it, as before (category "Credit card cashback" or "Cashback", with a reference when there is one). The app links it to the expected cashback on its own, or the owner links it in Rewards.
- Reward-point balances still come from screenshots (`verified`). Points earned by offers are shown by the app as an estimate until the next balance.

## 3. Production and Development database safety
- Treat Production as protected. Do not alter Production during a Development migration or test.
- When the user requests a Production-only operation, use the Production project only.
- When the user explicitly selects Development, use Development only.
- Never switch database projects/environments implicitly.
- For a Production-to-Development migration, preserve Production untouched; migrate the requested data to Development and verify records/data after migration.
- Do not claim a migration or database change succeeded until it has actually been executed and verified.
- Do not modify unrelated records or schema.

## 3a. The live database is the local Postgres on the BFF server (from 2026-12-04 evening); the text below about Aiven is the history up to then
- **Main database (owner decision 2026-12-04, "use local and neon, leave aiven"):** PostgreSQL 18.7 on the BFF server (140.245.251.65), database `wealth`, user `wealth`, listening on localhost only. Its password is in `/etc/wealth/local-db.env` on that server (root only) and `~/.wealth-relay/bff-local-db.env` on the PC. Never print it.
- **How the BSS reaches it:** Oracle's network rules block port 5432 between the servers, so systemd `wealth-dbtunnel` on the BSS server (key `/opt/wealth/dbtunnel.key`, forwarding-only entry in the BFF's `~/.ssh/authorized_keys`) forwards `127.0.0.1:15432` to the BFF's `127.0.0.1:5432`. `bss.env` has `WEALTH_JDBC_URL=jdbc:postgresql://127.0.0.1:15432/wealth`; backup of the Aiven version: `bss.env.bak-20261204-aiven-main`. If the tunnel drops, the BSS falls back to Neon read-only like before and returns by itself.
- **Neon stays the standby** (hourly full copy from the main; a manual copy of 85 tables / 97,123 rows took 49 s). **Aiven is left as is and no longer used by the BSS** (stale from 2026-12-04 17:00 UTC); it can be switched off or deleted when the owner decides.
- **Migrations** now go to the local database (the repo runner stops on the two files numbered 0088: apply in file-name order with a small script) and to Neon. Cutover method: stop `wealth-bss`, `pg_dump --data-only -Fc` from Aiven, truncate and `pg_restore --disable-triggers` as `postgres` on the BFF server, compare row counts, edit `bss.env`, start. Only one trigger differs from Aiven: `wealth_stock_list.wealth_audit_cols` (on Aiven only).
- **The AI agent on Vercel uses Neon** (`WEALTH_DB_URL`, set 2026-12-04 evening, owner: "use neon for ai agent and job need to run sync"). It writes its results (8 `wealth_stock_advisor_*` tables: runs, run_jobs, messages, agent_outputs, bull_bear_cases, predictions, reports, research_sources) to Neon only. The BSS merges them into the main: the BFF's minute tick calls `/internal/database/pull-agent` (rows changed in the last 15 minutes) and every hourly copy first pulls the last 24 hours, so the copy never erases them. A row is taken when the main has no such id or an older/empty change time; a clash with another key is skipped and logged. The agent sees the BSS's data (evidence) up to an hour late. A new table the agent writes to must be added to `AGENT_TABLES` in `DatabaseCopyServiceImple`.

### Aiven history (up to 2026-12-04 evening)
- The BSS runs on the Aiven PostgreSQL service (`pg-3a99de10`, database `defaultdb`, region blr). Its address, user and password are in `~/.wealth-relay/aiven-db.env`; on the server they are `WEALTH_JDBC_URL`, `WEALTH_DB_USERNAME` and `WEALTH_DB_PASSWORD` in `/etc/wealth/bss.env`. Never print them.
- Every query, migration, backup, check and fix goes to Aiven. Neon (`~/.wealth-relay/neon-db.env`) is the standby (owner decision, 2026-12-04): the BSS serves from it read-only when Aiven stops answering. Do not write to it by hand.
- **Direct replication was tried and reverted the same day.** A link (publication `wealth_standby_pub` on Aiven, subscription `wealth_standby_sub` on Neon, tool `bash scripts/db/standby-link.sh pre|status|stop|start`) ran briefly on 2026-12-04 evening, then the owner asked to go back to the hourly copy. It is stopped now: no publication, no subscription, no replication slot on Aiven. **The hourly full copy is back on**, its normal setting in `/etc/wealth/bff.env` on the BFF server (the earlier override `WEALTH_DATABASE_COPY_CRON=-` was removed, backup of that state in `bff.env.bak-20261204-nocopy`). The `standby-link.sh` tool is still in the repo if direct replication is wanted again; see [[wealth-standby-database]] for the risks (Aiven's disk fills if Neon stops reading; Neon's compute never sleeps while subscribed, which uses up its monthly free hours faster) before restarting it.
- Never call the BSS copy (`/internal/database/copy`) while a replication subscription exists on Neon: it empties Neon's tables and clashes with the link.
- A migration while the link is running: `standby-link.sh stop`, apply the migration to Aiven and to Neon (each on the owner's word), `standby-link.sh start`. Not needed while the link is stopped, as now — just apply to each database directly.
- Standby settings on the BSS server: `WEALTH_FALLBACK_JDBC_URL` (Neon direct host, not the -pooler one), `WEALTH_FALLBACK_DB_USERNAME`, `WEALTH_FALLBACK_DB_PASSWORD` in `/etc/wealth/bss.env` (backup `bss.env.bak-20261204-standby`). The BSS probes Aiven every 15 s, switches after 3 misses, switches back on the first hit.
- Migration `0054_audit_columns` was applied to Aiven and to Neon on 2026-12-04 (owner: "apply db sql" -> confirmed "0054_audit_columns.sql, both databases"). It adds `crtd_by`/`updt_by` (and `crtd_dt`/`updt_dt` where a table had no `created_at`/`updated_at`) plus a `wealth_audit_cols` trigger to every `wealth_` table except `wealth_schema_migrations`, `wealth_audit_log`, `wealth_data_version`, `wealth_role_menus` (81 of 85 tables). Snapshot before: `~/.wealth-relay/backup-schema-20261204-before-0054.json`.
- Migration `0102_bank_rates` (tables `wealth_bank_rates`, `wealth_banks`) was applied to Aiven and to Neon on 2026-12-04, each when the owner asked ("push", then "apply 0102 to Neon"). A write to Neon by hand is refused by the permission check until the owner asks for it in chat, so ask for the Neon step by name with every new migration.
- The Aiven free plan switches off when idle and its IP allowlist must stay limited to the BSS server and the owner. When its password changes, update `bss.env` (then restart `wealth-bss`), `aiven-db.env`, the AI agent's `WEALTH_DB_URL` on Vercel (then redeploy `ai-agent`), and the link: the password is also stored inside Neon's subscription (the owner chose the app's login for it), so run `standby-link.sh stop` before the change and `start` after it, or Neon stops reading and Aiven's disk fills.
- The AI agent (Vercel project `ai-agent`) reads and writes this database itself, through its setting `WEALTH_DB_URL` (from 2026-12-04; it no longer uses the Neon settings the old integration left there). Vercel has no fixed address, and on 2026-12-04 the allowlist was still "Open to all": limiting it to fixed addresses cuts the agent off, so decide how the agent gets its data before limiting it. Check with the agent's `dbwho` action.
- Rollback: copy `/etc/wealth/bss.env.bak-20261204` over `bss.env` and restart. Rows written to Aiven after the switch are not in Neon.

## 3b. Server network access and safe copy or restore (added 2026-12-05)
- **Addresses:** BFF server private `10.0.1.153`, public `140.245.251.65`; BSS server private `10.0.1.54`. The BSS reaches the BFF server's services by the private address.
- **The BSS uses the direct Postgres port since 2026-12-05 00:53 IST (owner: "change to direct").** `bss.env` has `WEALTH_JDBC_URL=jdbc:postgresql://10.0.1.153:5432/wealth?sslmode=require` (backup of the tunnel version: `bss.env.bak-20261205-tunnel`). On the BFF server Postgres also listens on `10.0.1.153` (`conf.d/10-bss-access.conf`), `pg_hba.conf` has one `hostssl` line allowing only `10.0.1.54/32` as `wealth` on database `wealth` (password required), the host firewall allows 5432 from `10.0.1.54` only (live and in `/etc/iptables/rules.v4`), and the owner added the Oracle ingress rule for TCP 5432 from `10.0.1.54/32`. Backups: `pg_hba.conf.bak-*` and `rules.v4.bak-*` beside the originals. The text in 3a about the tunnel is history: `wealth-dbtunnel` is no longer used by the BSS (0 connections) and is left installed for a quick rollback (point `WEALTH_JDBC_URL` back to `127.0.0.1:15432`, restart). Measured 2026-12-05: about 1 ms for a simple query either way.
- **Redis on the BFF server** listens on `10.0.1.153:6379`, firewall-limited to `10.0.1.54`, password required (`requirepass`); Oracle already allows 6379. The app's Environment screen shows a Redis Cloud address, not this one.
- **Before any copy, restore, truncate or overwrite of a database:** first read which database the live BSS uses now (count-only checks on `bss.env`, never its lines) and whether anything writes to the target (`pg_stat_activity`, newest row times). Never overwrite a database the live app writes to. Take a backup first and keep it until the owner confirms. On 2026-12-04 a restore into the BFF server's database overwrote rows the live app had written since 17:00 UTC; they were put back from the backup (transactions, balances, people, entries, splits, offer uses; the Gmail transaction the app had already re-imported was skipped), but edits to existing rows made in that window cannot be recovered. A backup of that moment is `~/.wealth-relay/backup-bff-local-db-20261204.dump`.
- **Migration `0105_latest_price_index`** (index `wealth_instrument_prices_latest_idx` and a rewritten `wealth_v_latest_prices`, same rows) was applied to the local database and to Neon on 2026-12-05 (owner: "you do it dont ask"); not to Aiven (stale). The three holdings queries dropped from about 200–320 ms to 5–8 ms. Snapshot of the old view: `~/.wealth-relay/backup-view-latest-prices-20261205-local.sql`. The hourly copy moves rows only, so a migration that changes a view or index must be applied to Neon by hand as well.
- Temporary copies of customer data (dumps, scratch databases, export files) are deleted from the servers as soon as the work is verified; the PC backup is the only kept copy.

## 4. Branch and deployment rules
- Respect the branch the user explicitly names.
- The user has a `v2` branch; do not merge into, overwrite, or otherwise disturb `v2` when the user says to leave v2 alone.
- When asked to work on Development, use the Development branch and keep unrelated branches untouched.
- When asked to create a new Vercel URL for `v2`, configure the Vercel project/deployment for that branch; do not silently change the Production deployment.
- When asked to commit, make the requested commit and report the branch and commit SHA. Do not claim a commit was made if it was not.

## 5. Spending ledger rules
- For a spending entry, use the bank/account explicitly mentioned by the user.
- If the user does not mention a source bank, default to BOI.
- If BOI does not have sufficient available balance, ask the user which bank/account to use; do not choose another account yourself.
- Deduct spending from the selected source bank in the wealth ledger/accounting workflow as applicable, and include it in today's, this week's, this month's, and this year's spending totals.
- Keep transaction insertion subject to Section 1: adding the transaction itself writes only to `wealth_transactions`. Do not mutate account or balance tables as a side effect.

## 5a. Slice credit-card spending and Monies rewards
- A purchase charged to the Slice credit card is an expense against the card account, not an immediate cash deduction from Slice Savings or another bank account.
- Record each card purchase once against the Slice credit-card account in `wealth_transactions`; include it in spending totals and increase the estimated card liability under the existing card-liability calculation.
- A Slice credit-card purchase (including a card-funded investment purchase) earns Monies under the active Slice scheme. Count only eligible `expense` / `investment` transactions attached to a Slice account whose account type is `credit_card`; exclude Slice Savings spends, card-bill transfers/payments, refunds, cashback credits, duplicate rows and statement-summary/liability rows.
- The Slice Monies rate is tiered: 1% below 3,00,000 Monies, 1.5% from 3,00,000, and 2% from 5,00,000. Use the scheme and recorded balance as the source of truth; do not invent a reward credit.
- **Before recording anything from a screenshot or statement, query the relevant Production/selected-environment transaction table for the same user, date, amount, merchant/description, account, and external reference.** Compare every visible entry individually. Treat existing matching rows as already recorded; do not insert them again or add their amount/reward a second time. Insert only genuinely missing transactions, and verify the final rows and totals after the operation.
- When a screenshot lists multiple transactions, classify each row by its actual account and direction: card purchase, savings/debit purchase, cashback/income, refund, transfer, or other. Do not assume every row in a Slice Activity screen is a card purchase. Confirm the linked `account_id` and `account_type` from `wealth_accounts`; a displayed merchant or card brand alone is not enough.
- Record cashback separately as income in the account where it was credited (for example, Slice Savings); never include cashback as card spend or as Monies-earning spend unless the active scheme explicitly says otherwise.
- The app itself writes the cashback an offer earns into `wealth_transactions` when a payment is accepted (kind `income`, category `Cashback`, `external_ref` `reward:<earning id>`). That entry IS the expected cashback. When the real credit later arrives (email or screenshot), do not insert another income row: report it as already recorded (`matched_existing`). Points are never transactions: the app adds them to their reward program.
- Calculate Monies only from eligible, non-duplicate card purchases not already represented in the reward ledger/balance baseline. Apply the correct tier rate and rounding rules. Do not count transactions already reflected in a newer reward balance screenshot.
- Show Monies earned from eligible card purchases after the latest recorded reward-balance timestamp as a clearly labelled **estimated** accrued amount added to the displayed effective Monies balance/value. Do not write estimated Monies into `wealth_reward_balances` or create reward events automatically. When a newer bank/app reward balance screenshot is recorded, its timestamp becomes the new baseline so the same card purchases are not counted twice.
- A card bill payment is a transfer that reduces the card liability and cash account balance as appropriate; it is not a second expense and does not earn Monies.
- Keep rewards/points value separate from net worth unless the user explicitly confirms it is withdrawable cash or a realizable asset.

## 6. Portfolio and stock-analysis rules
Whenever the user asks about their portfolio or stocks:
- Review overall portfolio diversification.
- Review MTF exposure and associated risk.
- Suggest ways to reduce borrowing/interest costs.
- Recommend only strong, high-quality growth stocks.
- Maintain balance across permitted sectors.
- Keep small-cap exposure within the user's defined limits; do not expand it casually.
- Apply BUY / HOLD / SELL logic consistently and explicitly.
- Keep explanations concise and avoid unnecessary long write-ups.
- Do not suggest F&O or non-Indian markets unless the user explicitly asks.

## 6a. Buttons look and work the same on every broker card (added 2026-12-10)
- Every broker card (Angel One, Zerodha, Upstox, INDstocks, future ones) uses the same button styles: Save is the only filled green button; Test, Fetch holdings, Sign in and Copy are outlined; Disconnect is the red outline. Same order: Disconnect, the action, Save.
- Do not give one broker a different style for the same job. A button the broker does not need is shown greyed (disabled), not hidden or styled differently; say why in a short hint.
- Links styled as buttons have no underline.

## 7. Assistant responsibility and verification
- Apply these rules yourself; do not treat them merely as application documentation.
- Before a Wealth operation, consult this file on the selected working branch when accessible.
- If the user has already specified a constraint, do not ask them to repeat it.
- If a requested action conflicts with these rules, or required evidence/access is missing, explain the exact blocker rather than guessing or claiming success.
- Report only actions actually completed and verified.
