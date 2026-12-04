# Wealth migration by module and menu

- **Date:** 2026-11-26 (v2: every menu and every screen)
- **Status:** draft for the owner's review
- **Builds on:** [Spring Boot migration plan](2026-11-25-springboot-migration-plan.md) (phases, risks) and
  [migration design](2026-11-25-wealth-migration-design.md) (modules M1–M14, database rules, cut-over). Those stay the reference for
  architecture and data. This document fixes the **order**, the **actions of every module** and the **content of every screen**.
- **Order asked by the owner:** customers, then admin, then accounts, then every other menu.
- **Sources:** the old routes in `api/_routes/` (their header comments and code), the shared files they call (`_ingest.js`, `_queries.js`,
  `_loans.js`, `_offers.js`, `_rewards.js`, `_accept.js`, `_dataquality.js`, `_screenshots.js`), `api/_roles.js` and the screens in `app.js`.
- **Detail per API, screen, DTO, entity and table:** [docs/migration/](../migration/README.md).

**Contents:** 1 State · 2 Build recipe · 3 UI shell and shared pieces · 4 Menu map · 5–17 one section per module · 18 Agents and scheduled
jobs · 19 Done · 20 Open questions

## 1. Where things stand

| Piece | State on 2026-11-26 |
|---|---|
| Customers: login, me, logout, register, password reset | Built in BSS, BFF and UI; tested locally end to end. BFF deployed to the Oracle VM (`140.245.251.65`). |
| Health | BFF `GET /wealth/api/v1/health` reports bff, bss, db, redis. The UI login page has a System status panel. |
| UI | Vercel `wealth-ui` (deployed, not pushed). `/` opens the login page. Rules in `wealth-ui-dev/rules.md`. |
| Live BFF to BSS | Not connected: the VM's `WEALTH_BSS_BASE_URL` still points at a stopped local BSS. The live BSS is `140.245.200.17:8081`, reachable through the Cloudflare tunnel. |
| Admin account | `karthickkeyan303@gmail.com` exists with role `admin` in the new database. |

## 2. How every module is built

1. **Read the old route** and the functions it calls. Copy every action, rule, error message and table into the module section here before
   coding. If the code and this document disagree, the code wins and this document is corrected.
2. **BSS:** contract → controller → service interface → service impl → DAO interface → DaoImple → query constants. Every query filters by
   `USER_ID` taken from the token context, never from the body (design D-4).
3. **BFF:** contract → controller → validator → one method each on `WealthFeignClient`. Paths are constants in `WealthConstants`.
4. **UI:** each screen calls `api(ENDPOINTS.<module>.<action>)`; endpoints are constants in `src/lib/constants.ts`. Shared components
   first, no duplicate code (`wealth-ui-dev/rules.md`).
5. **Paths:** BFF `/wealth/api/v1/<module>/<action>`, BSS `/wealth-service/api/v1/<module>/<action>`, `POST`, lowercase hyphenated. Health
   checks are the only `GET`. Old `GET` reads become `.../list` or `.../view` actions.
6. **`dryRun`:** every write that accepts `?dryRun=1` today keeps a `dryRun` flag in the request body.
7. **Tests:** BSS service and DAO tests, one test that user A cannot read or change user B's rows, BFF controller and validator tests.
8. **Parity:** the same data in the old app and the new stack gives the same numbers on that screen (design §7).

Action names marked **proposed** follow these rules and are confirmed when each module starts.

### 2.1 Kafka and Redis (added 2026-11-26)

Reads are served from Redis read models, rebuilt from the database on a miss; counts and totals are kept in a per-user summary and not computed
on each request; the owner's writes are saved at once and agent, import and system writes are queued on Kafka and saved in the background. Every
module section below is built to this: its list APIs read the cache, and its writes publish an event after the DB commit. Details, topics, keys,
failure handling and the build order are in [kafka-redis.md](../migration/kafka-redis.md). It needs the owner's decisions in its §9 (own TLS Redis
first).

## 3. UI shell and shared pieces

Built once, in module 2's slot, before the first data screen. Every later screen uses them.

**Navigation (as today):**
- Phone: bottom bar with Overview, Banks, Investments, Transactions and More. More opens a hub with the other screens.
- Desktop: top menu in three groups, as the old `VIEW_GROUPS`: **Your money** (Overview, Banks, Investments, Interest, Rewards,
  People, Account offers), **Activity** (Transactions, Alerts, Subscriptions, Upload), **Tools** (Stock Advisor, Angel One, Records,
  Data quality, Settings, Jobs, AI data, API usage, Provider health).
- Each screen has an eyebrow with its group and a title.
- The menu shows only the user's menus (`me.menus`, `null` = all). Tools screens other than Stock Advisor show only for admins.
  Hiding is for display; the BSS check (module 2) is the protection.

**Shared components** (`src/components/`): app shell and nav, page header, card, stat tile, money value with a status badge
(verified, reported, estimate, stale), list and table rows, filter bar (search, kind, account, date presets), chart with tap-to-read
and zoom, form fields (already: `Field`), dialog or bottom sheet, confirm step, toast, loading skeleton, empty state, error state with retry,
System status (already: `HealthCheck`).

**Shared helpers** (`src/lib/`): `api.ts` and `constants.ts` (already), `format.ts` for INR amounts, Indian digit grouping (₹1,26,297.54) and IST
dates, `types.ts` for every DTO.

**Rules for every screen:** loading, data, empty and error states; phone, landscape and desktop checked; money always shown with its status,
estimates never shown as verified; reward points never added to net worth.

## 4. Menu map

Every screen of the old app (`views` in `app.js`), with its module. Menu key is the role-menu key from `_roles.js`; screens without one are
open to every signed-in user (core) or admin only.

| # | Screen (old view) | Group | Menu key | Who | Module |
|---|---|---|---|---|---|
| 1 | Sign in, register | — | — | public | customers |
| 2 | Settings (`settings`) | Tools | — | admin | admin |
| 3 | Records (`other`) | Tools | — | admin | admin |
| 4 | Bank Balances (`banks`), account details (`bank-detail`) | Your money | `banks` | user | accounts |
| 5 | Overview (`overview`) | Your money | `overview` | user | dashboard |
| 6 | Transactions (`transactions`) | Activity | `transactions` | user | transactions |
| 7 | Investments (`investments`) | Your money | `investments` | user | investments |
| 8 | Angel One (`angel-one`) | Tools | — | admin | investments |
| 9 | Interest (`interest`) | Your money | `interest` | user | interest |
| 10 | Alerts (`alerts`) | Activity | `alerts` | user | obligations |
| 11 | Active Subscriptions & Mandates (`subscriptions`) | Activity | `subscriptions` | user | obligations |
| 12 | Rewards (`rewards`) | Your money | `rewards` | user | rewards |
| 13 | Account offers (`offers`) | Your money | `offers` | user | rewards |
| 14 | Money lent & splits (`lending`) | Your money | `lending` | user | people |
| 15 | Public lend page (`/l/:token`) | — | — | public link | people |
| 16 | Upload (`upload`) | Activity | `upload` | user | uploads |
| 17 | Data quality (`data-quality`) | Tools | — | admin | quality |
| 18 | Scheduled jobs (`jobs`) | Tools | — | admin | jobs |
| 19 | Stock Advisor (`stock-advisor`) | Tools | `stock-advisor` | admin (2026-11-14) | advisor |
| 20 | AI data, API usage, Provider Health | Tools | — | admin | advisor |
| 21 | More (`more`) | — | — | user | shell |

**Build order:** customers → admin (with the UI shell and the route guard) → accounts → dashboard → transactions → investments → interest →
obligations → rewards → people → uploads → quality → jobs → advisor. Overview reads accounts, transactions, investments and interest, so its first
version shows bank totals only and fills in as those modules land.

## 5. Module 1 — customers

**Old routes:** `auth.js`, `clear-session.js`. **Table:** `wealth_users`. **Redis:** `wealth:rl:*`.

| Action | Old | New (BFF `/wealth/api/v1/customers/users/…`) | State |
|---|---|---|---|
| Sign in | `POST /api/auth?action=login` | `login` | **Built** |
| Who am I | `GET /api/auth` | `me` | **Built** |
| Sign out (this browser) | `POST /api/auth?action=logout`, `GET /api/clear-session` | `logout` | **Built** |
| Sign out everywhere | `POST /api/clear-session` (`session_version` + 1) | `logout-all` **proposed** | To do (D11) |
| Register with the owner's key | `POST /api/auth?action=register` | `register` | **Built**, no screen |
| Reset a password (admin) | `POST /api/auth?action=reset` | `password/reset` | **Built**, screen in module 2 |

**Rules kept:** email trimmed and lowercased; password 10–200 characters; 5 failed sign-ins per email and 20 per IP in 15 minutes; register and reset
share the IP limit; one message for a wrong password and an unknown email; reset is admin only and signs out the target's old sessions; resetting
your own password keeps this session.

**UI**
- **Sign in** (built): email, password with show or hide, error box, System status panel.
- **Register** (to build): email, password, owner's secret key. Reached from a small link on the sign-in page.
- **Account menu** (in the shell): signed-in email and role, Sign out, Sign out everywhere (old "Clear session": also clears this browser's saved
  `wealth:*` settings; confirm step first, data untouched).

**Left to do:** `JWT_ACCESS_TOKEN_LIFETIME_SECONDS=604800` (D4) and `WEALTH_ACCESS_KEY` on the VM; the live BFF pointed at the live BSS.

## 6. Module 2 — admin

**Old routes:** `roles.js`, `snapshot.js`, the guard lists in `_roles.js` and `router.js`. **Tables:** `wealth_role_menus`, `wealth_users`,
`wealth_snapshots`.

| Action | Old | New (proposed, `admin/…`) | Who |
|---|---|---|---|
| Roles and their menus | `GET /api/roles` | `roles/list` | admin |
| Choose a role's menus | `POST /api/roles {role, menus[]}` | `roles/update-menus` | admin |
| Saved records | `GET /api/snapshot` | `records/list` | admin |
| Reset a user's password | module 1 | — (screen only) | admin |

**Rules kept:** two fixed roles. `admin` always sees every menu and cannot be changed. `user` gets the menus the admin ticks, at least one; unknown
keys are refused. A change clears that user's caches.

**Route guard.** Today `router.js` blocks a non-admin when the route is admin only (`ADMIN_ONLY_ROUTES`: angel) or when the role has none of the
menus that use the route (`ROUTE_MENUS`). The BSS gets the same check in its interceptor, from the cached user context, before any module code
runs. The map moves as it is:

| Route (old) | Menus that may call it |
|---|---|
| rewards | rewards, overview, banks |
| loans | lending, transactions |
| splits | banks, lending, transactions |
| interest | interest, overview, banks |
| planned-bills, obligations | alerts, subscriptions, overview |
| transaction-review, transaction-accept | transactions, overview |
| ledger | transactions, overview, banks |
| positions | investments, overview |
| holdings | investments, overview, banks |
| account-detail | banks |
| uploads | upload |
| account-offers | offers, rewards |
| offer-earnings | rewards, transactions, offers, overview |
| stock-advisor | stock-advisor |

Core routes (auth, dashboard, accounts, balances, prices, health) are not guarded. Each new module adds its row here.

**UI**
- **Settings:** a role card per role with its menus as tick boxes grouped by Your money, Activity, Tools, and a count; Save. The admin role shows
  as locked. A **Reset password** form (email, new password). **Sign out everywhere** button.
- **Records (`other`):** saved snapshots with search, type chips and the date of each record.

**Open:** a user list or adding a user from the screen does not exist in the old app. Wanted?

## 7. Module 3 — accounts (Bank Balances)

**Old routes:** `accounts.js`, `account-detail.js`, `balances.js`, `splits.js`; functions `createAccount`, `setFdTerms`, `recordBalance` (`_ingest.js`),
`accountDetail` (`_queries.js`). The bank list itself comes from `dashboard` today. **Tables:** `wealth_accounts`, `wealth_account_subtypes`,
`wealth_account_balances`, view `wealth_v_latest_balances`, account splits tables (migration 0019).

| Action | Old | New (proposed, `accounts/…`) | Who |
|---|---|---|---|
| Bank list with balances | part of `GET /api/dashboard` | `list` | user |
| One account's page | `GET /api/account-detail?id=` | `detail` | user, own accounts |
| Add an account | `POST /api/accounts {subtype, institution, name, maskedIdentifier?, currency?, fdTerms?}` | `create` | owner |
| FD terms | `PATCH /api/accounts {accountId, fdTerms:{principal, bookedOn, maturityOn, payout, compounding}}` | `fd-terms/update` | owner |
| Record a balance | `POST /api/balances {accountId, balance, asOf?, status?, note?}` | `balances/record` | owner or agent |
| Splits of an account | `GET /api/splits?accountId=` | `splits/list` | owner |
| Split balance | `POST /api/splits/balances` | `splits/balances/record` | owner or agent |
| Money into or out of a split | `POST /api/splits/moves` | `splits/moves/create` | owner or agent |

**Rules kept (`rules.md`):** recording a transaction never changes a balance (§1); this module is where balances are written. A screenshot balance is
`reported`, never `verified`; `pending_reconciliation` is never used (§2). Balances append to the history; only a newer `verified` bank balance also
updates the account row. Account detail is cached per user and IST day; any write clears the user's caches.

**State (2026-11-26): read side built** — `accounts/list`, `accounts/detail`, `accounts/subtypes` and `accounts/splits/list` in BSS, BFF and UI
(Banks screen at `/banks`, account page at `/banks/<id>`), tested locally and not pushed. Totals add the latest rupee balance of each active
account by category (cash and deposits, investments, amount owed); foreign-currency balances and balances waiting for reconciliation show on the
card but are not added. **Left for the modules that own the data:** month in and out and the latest 25 transactions (transactions module),
the interest share of a split and the card "spends since the last balance" estimate (interest and transactions modules), holdings value and
foreign exchange for investment accounts (investments module). The write actions (`create`, `fd-terms/update`, `balances/record`,
`splits/balances/record`, `splits/moves/create`) are not built yet and wait for the Kafka and Redis decisions.

**UI**
- **Bank Balances:** one card per account (bank, name, last digits, balance with its status and date), grouped by type, with totals. Tap a card to
  open its details.
- **Account details:** back to all accounts; balance and status; balance history; this month in and out; the latest 25 transactions; account splits
  with their estimated balances and moves; FD terms for fixed deposits.
- **No forms in the old app:** adding an account, FD terms, recording a balance and split moves are done today by agents, scripts and the Upload
  sheet ([screens.md](../migration/screens.md) §4). New forms for them are built only if the owner asks.

## 8. Module 4 — dashboard (Overview)

**Old route:** `dashboard.js` (and `_queries.js`). Reads accounts, transactions, positions, holdings, prices, interest, planned bills, rewards and
the broker ledger. **Cache:** Redis by data version and IST day (`wealth:dashboard:*`). `?model=v1|v2` compares the account models (v2 is
default).

| Action | Old | New (proposed) | Who |
|---|---|---|---|
| Overview data | `GET /api/dashboard` | `dashboard/view` | user; owner-only parts (records, rewards) dropped for other roles |

**UI (Overview):** alert banner (bills due, items to review) that opens the right screen; net worth at the top with its parts; spending this month
and by category, each card opening a breakdown; charts with tap-to-read, filter and zoom. Every amount carries its status.

**Parity:** net worth, each bank total and month and year spending equal the old Overview on the same data.

## 9. Module 5 — transactions

**State (2026-11-27): phase 1 built locally** (BSS, BFF, UI, nothing pushed): `list` (search, kind, account and date filters done by the query, keyset cursor, 50 a page, first page cached with Refresh), `create` and `delete` (also removes the cashback entry and cancels the offer uses). The Transactions menu row (`transactions`, `/transactions`) is off until an admin switches it on. **Not built:** waiting-for-review accept, apply offers, dismiss (they write balances and need the offers module), account assignment and duplicates.

**Old routes:** `ledger.js`, `transaction-review.js`, `transaction-accept.js`; `_accept.js`, `_offers.js`. **Tables:** `wealth_transactions`,
`wealth_accounts`, `wealth_account_balances`, `wealth_offer_uses`, `wealth_category_symbols`.

| Action | Old | New (proposed, `transactions/…`) |
|---|---|---|
| List (paged, first page cached) | `GET /api/ledger` | `list` |
| Add | `POST /api/ledger {kind, category, description, amount, account / accountId, date, externalRef?}` | `create` |
| Delete | `DELETE /api/ledger?id=` | `delete` |
| Waiting for review | `GET /api/transaction-accept` | `review/list` |
| Accept (writes the balance, applies matching offers) | `POST /api/transaction-accept {action:'accept', transactionId, applyOfferIds?}` | `review/accept` |
| Apply offers to an accepted payment | `{action:'apply_offers'}` | `review/apply-offers` |
| Dismiss (keep, balance untouched) | `{action:'dismiss'}` | `review/dismiss` |
| Account suggestions | `GET /api/transaction-review` | `assign/suggestions` |
| Assign accounts | `POST /api/transaction-review {action:'assign', assignments[]}` | `assign/update` |
| Mark or unmark duplicate | `{action:'mark_duplicate', transactionId, duplicateOf}` | `duplicate/update` |

**Rules kept:** kinds are income, expense, transfer, investment, liability; amount above 0 and at most 10^12; date `YYYY-MM-DD`; the account must be
the user's own; an external reference already recorded is refused. New transactions start `pending`; only Accept writes the balance (`rules.md` §1).

**UI (Transactions):**
- **Waiting for review** at the top: each payment with the balance after Accept and the matching offers; Accept, Apply offers, Dismiss.
- **Activity list:** search, kind chips, account, date presets and a custom range, active filter chips with clear, totals for the shown rows, "Load
  more" (60 at a time), delete with a confirm step.
- **Add entry** form (kind, amount, category, account, date, description). After an expense or investment, offer to split it with people (module 9).
- Assigning accounts and marking duplicates have no screen in the old app (agent calls only).

## 10. Module 6 — investments (Investments, Angel One)

**Old routes:** `holdings.js`, `positions.js`, `prices.js`, `refresh-market-prices.js` (cron), `angel.js`. **Tables:** `wealth_holdings`,
`wealth_instruments`, `wealth_instrument_prices`, view `wealth_v_latest_prices`, `wealth_investment_assets`, `wealth_positions`,
`wealth_market_prices`, `wealth_price_history`; broker ledger (migration 0011).

| Action | Old | New (proposed, `investments/…`) | Who |
|---|---|---|---|
| Set a holding | `PUT /api/holdings {accountId, instrumentId, quantity, investedValue?, asOf?, evidence, releasePriceHold?}` | `holdings/update` | owner or agent |
| Add a fixed deposit | `POST /api/positions` | `positions/create-fd` | owner |
| Store prices | `POST /api/prices {items:[{assetClass, symbol, price, currency, asOf, source, fxToInr?}]}` | `prices/record` | agent or owner |
| Daily price refresh | cron → `refresh-market-prices` | scheduled job in the BSS | system |
| Angel One holdings, funds and positions (read only) | `GET /api/angel` | `angel/view` | admin |

**Rules kept:** a failed quote never writes "fresh"; a price hold or the metal policy (IBJA 999 per gram from the agent, futures only when the owner
chooses) leaves a quote alone; USD values use the published daily rate first; Angel One keys stay server side and the call is read only.

**UI**
- **Investments:** total invested, current value and gain; holdings grouped by type (equity, mutual fund, US, gold, silver, FD, PF) with quantity,
  price and its age, value and gain; stale prices marked.
- **Angel One (admin):** connection state (and which settings are missing), holdings, funds and positions, Refresh.

## 11. Module 7 — interest

**Old routes:** `interest.js`, `nightly.js`, `interest-accrual.js`. **Tables:** `wealth_interest_ledger`, `wealth_interest_links`,
`wealth_interest_products`, `wealth_interest_rates`, `wealth_interest_statements`, `wealth_interest_sources`.

| Action | Old | New (proposed, `interest/…`) | Who |
|---|---|---|---|
| Interest view | `GET /api/interest` | `view` | owner |
| Verified rate period | `POST /api/interest/rates` | `rates/record` | agent or owner |
| Set up an account | `POST /api/interest/accounts` (rate, payout, period start, pause) | `accounts/update` | user, own accounts |
| Nightly accrual | cron `nightly` (01:30 IST), `interest-accrual` | scheduled job in the BSS | system |
| `interest/run`, `interest/credits` | retired (410) | **not migrated** | — |

**Rules kept:** interest is written only by the nightly job, one "interest this month" row per account (`rules.md` §2a). The scheduler switch moves
in the same change that turns the Vercel cron off, so interest is never counted twice.

**UI (Interest):** per account the rate, accrued this month, credited, and the day-by-day ledger; month totals; account setup form (rate, payout,
period start, pause); Refresh.

## 12. Module 8 — obligations (Alerts, Subscriptions)

**Old routes:** `obligations.js`, `planned-bills.js`. **Tables:** `wealth_recurring_obligations`, `wealth_payment_occurrences`,
`wealth_planned_bills`, `wealth_subscriptions`.

| Action | Old | New (proposed, `obligations/…`) |
|---|---|---|
| Obligations by account with the next payment | `GET /api/obligations` | `list` |
| Bills, subscriptions, commitments | `GET /api/planned-bills` | `bills/list` |
| Mark a bill paid, cancelled or planned | `PATCH /api/planned-bills {id, status}` | `bills/update-status` |

**UI**
- **Alerts:** bills due soon and overdue, each with amount, payee, account and due date, and a **Paid** button.
- **Active Subscriptions & Mandates:** subscriptions and mandates with amount, frequency, next due date and account; commitments grouped by account.

## 13. Module 9 — rewards (Rewards, Account offers)

**Old routes:** `rewards.js`, `account-offers.js`, `offer-earnings.js`; `_rewards.js`, `_offers.js`. **Tables:** `wealth_reward_programs`,
`wealth_reward_balances`, `wealth_reward_events`, `wealth_account_offers`, `wealth_offer_uses`.

| Action | Old | New (proposed, `rewards/…`) | Who |
|---|---|---|---|
| Programs, balances, ₹ value, cashback | `GET /api/rewards` | `view` | owner |
| New balance | `POST /api/rewards/balances` | `balances/record` | owner or agent |
| Earned, redeemed, expired, adjusted | `POST /api/rewards/events` | `events/record` | owner or agent |
| Program and its ₹ rate | `POST /api/rewards/programs` | `programs/save` | owner or agent |
| Offers and accounts | `GET /api/account-offers` | `offers/list` | user |
| Add or change an offer | `POST /api/account-offers {id?, accountId, title, merchants, benefitType, benefitValue, …}` | `offers/save` | user |
| Undo the latest use | `{action:'undo_use', offerId}` | `offers/undo-use` | user |
| Remove an offer | `DELETE /api/account-offers?id=` | `offers/delete` | user |
| What offers earned | `GET /api/offer-earnings` | `earnings/list` | user |
| Cashback arrived | `{action:'received', earningId, creditedTransactionId?, creditedOn?}` | `earnings/received` | user |
| Reopen | `{action:'expected'}` | `earnings/reopen` | user |
| Change the receiving account | `{action:'receive_account', earningId, accountId}` | `earnings/receiving-account` | user |
| Cancel | `{action:'cancel'}` | `earnings/cancel` | user |

**Rules kept:** expected cashback is created when a payment is accepted; the real credit is matched, never counted twice (`rules.md` §2b); points
stay out of net worth.

**UI**
- **Rewards:** each program with its points, ₹ value where a rate is known and the date of the balance; events; cashback from transactions.
- **Account offers:** offers per account (merchants, benefit, limits, uses); money still to arrive with a suggested credit, money received; add,
  edit, remove, undo use, mark received.

## 14. Module 10 — people (Money lent & splits, public lend page)

**Old routes:** `loans.js` (13 actions), `lend-view.js` (public); `_loans.js`, `_lendshare.js`. **Tables:** `wealth_people`,
`wealth_person_aliases`, `wealth_person_entries`, `wealth_person_rollups`, `wealth_bill_splits`, `wealth_bill_split_shares`,
`wealth_lend_requests`, `wealth_lend_comments`.

| Action | Old (`/api/loans…`, every POST takes `dryRun`) | New (proposed, `people/…`) |
|---|---|---|
| People, what each owes, splits, suggestions | `GET /api/loans` | `list` |
| Add or update a person | `POST /people` | `persons/save` |
| Link transfers or add a cash amount | `POST /entries` | `entries/create` |
| Move an entry to another person | `POST /entries/move` | `entries/move` |
| Note on an entry | `POST /entries/note` (handler exists, not routed: see below) | `entries/note` |
| Owner comment to a person | `POST /comments` (handler exists, not routed: see below) | `comments/create` |
| Split a bill | `POST /splits` | `splits/create` |
| Cancel a split | `POST /splits/cancel` | `splits/cancel` |
| A person paid their share | `POST /shares/paid` | `shares/paid` |
| Write off, undo or remove a record | `POST /records` | `records/update` |
| Another name in bank text | `POST /people/names` | `persons/names` |
| Merge two people | `POST /people/merge` | `persons/merge` |
| Share link on or off | `POST /share` | `share/update` |
| Accept or decline "I've paid" | `POST /requests/decide` | `requests/decide` |
| Close everything into one amount | `POST /roundoff` | `roundoff` |
| Public page | `GET /l/:token`, `POST {amount, paidOn, method, note}` | `public/view`, `public/paid` (no sign-in, token only) |

**Found while planning:** `loans.js` has handlers for `loans/entries/note` (`setEntryNote`) and `loans/comments` (`addOwnerComment`), and the old
UI calls both, but `router.js` does not register them, so the router most likely answers "Not found" today. The new stack includes both actions;
the old app is left as it is unless the owner asks for a fix.

**UI**
- **Money lent & splits:** each person with what they owe and the due date; open a person for entries, notes and comments; add amounts; split a bill
  (equal or per person, GST shared); mark shares paid; suggestions to review; merge, alias, write off; share link; "I've paid" requests to accept or
  decline.
- **Public lend page** (`/l/[token]`): the person's own summary and an "I've paid" form; no app menus, no sign-in.

## 15. Module 11 — uploads (Upload)

**Old routes:** `uploads.js`, `email-imports.js`; `_screenshots.js`. **Tables:** `wealth_upload_screenshots`, `wealth_email_imports`,
`wealth_transactions`.

| Action | Old | New (proposed, `uploads/…`) | Who |
|---|---|---|---|
| My screenshots (waiting, read, failed) | `GET /api/uploads` | `list` | user |
| Take back a failed screenshot | `DELETE /api/uploads?id=` | `delete` | user |
| Save sheet rows | `POST /api/uploads {password, transactions[], accounts[], lending[], investments[]}` | `sheets/save` | user |
| Read a screenshot or PDF with the vision model | `POST /api/uploads {password, screenshot, accountId?}` | `screenshots/read` | user |
| Record a reviewed email | `POST /api/email-imports` | `emails/record` | agent or owner |
| Which emails are processed | `GET /api/email-imports/seen?ids=` | `emails/seen` | agent or owner |

**Rules kept:** password asked every time; 500 transaction rows and 50 per other sheet; existing rows skipped, never duplicated; one wrong row stops the
whole upload and names the sheet and row; payments read from screenshots wait as `pending`.

**UI (Upload):** Excel upload with the four sheets (Transactions, Accounts, Lending, Investments) read in the browser, preview, password, save; sample
file download with a "How to fill" sheet; screenshot or PDF upload with an optional account; list of uploads with their state.

## 16. Module 12 — quality and jobs (Data quality, Scheduled jobs)

**Old routes:** `data-quality.js`, `reconcile.js`, balance review (`_balancereview.js`), `jobs.js`, `jobs-run-now.js`, `jobs-test.js`,
`jobs-dispatch.js`, `jobs-worker.js`, `backup.js`, `nightly.js`. **Tables:** `wealth_data_quality_acceptances`, `wealth_sync_issues`,
`wealth_job_queue`, `wealth_job_runs`, `wealth_scheduled_jobs`, `wealth_scheduled_job_runs`.

| Action | Old | New (proposed) | Who |
|---|---|---|---|
| Open data issues | `GET /api/data-quality` | `quality/list` | admin |
| Accept an issue with a reason | `POST {issueId, reason}` | `quality/accept` | admin |
| Reject a stored quote | `{action:'reject_price', instrumentId, asOf, source, reason?}` | `quality/prices/reject` | admin |
| Store a corrected price | `{action:'change_price', instrumentId, price, replaces?, reason?}` | `quality/prices/change` | admin |
| v1 against v2 per category | `GET /api/reconcile` | `quality/reconcile` | admin |
| Scheduled jobs and queue counts | `GET /api/jobs`, `PUT /api/jobs` | `jobs/list`, `jobs/update` | admin |
| Run a job now | `POST /api/jobs/run-now {id}` | `jobs/run-now` | admin |
| Probe | `jobs/test` | `jobs/test` | system |
| Dispatch, worker, backup, nightly | cron | BSS scheduler and executor | system |

**Rules kept:** an accepted issue is kept with its reason, never deleted; a corrected price is stored as an owner correction; backups are encrypted and
off-site (storage per D5); the Jobs screen shows which backup settings are missing, by name only.

**UI**
- **Data quality:** issues by type with Accept (reason required); price jumps with Reject or Change; v1 and v2 comparison.
- **Scheduled jobs:** each job with schedule, last run, result and Run now; queue counts; backup settings present or missing.

## 17. Module 13 — advisor (Stock Advisor, AI data, API usage, Provider Health)

**Old routes:** `stock-advisor.js` (+ settings, free-run), the debate in `_lib/stock-advisor-debate.js` (start, progress, queue, worker, resume),
`stock-advisor-schedule.js`, `stock-advisor-scheduled.js` (cron), `stock-advisor-data-collection.js`, `ai-data.js`, `api-usage.js`, `providers.js`.
**Tables:** `wealth_stock_advisor_*` (runs, reports, messages, bull and bear cases, research sources, settings, schedule runs, data collection
runs), `wealth_provider_api_keys`, `wealth_api_audit`. Largest module (about 4.2k lines).

| Area | Old | New (proposed, `advisor/…`) |
|---|---|---|
| Reports and runs | `GET /api/stock-advisor?run_id=`, `POST` (agent reports) | `reports/list`, `reports/record` |
| Auto-research settings | `stock-advisor/settings` GET, POST | `settings/view`, `settings/save` |
| Free-model pilot | `stock-advisor/free-run` | `free-run` |
| Debate | `debate/start`, `progress`, `queue`, `worker`, `resume` | `debate/start`, `debate/progress`, `debate/queue`, `debate/resume`; worker becomes a BSS job |
| Schedule | `schedule` GET, PUT; `schedule/run-now`; `scheduled-run` (cron 18:45 IST) | `schedule/view`, `schedule/save`, `schedule/run-now`; cron becomes a BSS job |
| Data collection | `stock-advisor/data-collection` | `data-collection/run` |
| AI data | `GET /api/ai-data` (run, q, ticker, provider, verification, source_type) | `ai-data/list` |
| API usage | `GET /api/api-usage` | `api-usage/list` |
| Provider keys and status | `POST /api/providers` (fincrux keys list, add, update, configure, delete; provider key get, save, delete; status; research) | `providers/…` one action each |

**Rules kept:** the free-model pilot never calls a billable model; keys stay server side and are shown masked; only public company and ticker
identifiers leave the app; model calls need an explicit key off Vercel (D6).

**UI**
- **Stock Advisor:** tabs (overview, full report, chat), run picker, filters by stock and agent, Refresh, schedule and settings.
- **AI data:** stored evidence with filters (run, search, ticker, provider, verification, source type).
- **API usage:** calls per provider and day.
- **Provider Health:** a card per provider with status and an editable key (masked); Fincrux keys with priority and ticker sharding.

## 18. Agents and scheduled jobs

Some old routes are called by agents with `WEALTH_INGEST_SECRET` (Bearer), not by a signed-in user: balances, prices, holdings, interest rates, rewards
balances, events and programs, account split balances and moves, email imports, Stock Advisor reports. Cron calls: `nightly`, `refresh-market-prices`,
`jobs/dispatch`, `jobs/worker`, `stock-advisor/scheduled-run`.

- **Agents:** the BFF needs an agent path that accepts the agent token for these actions only and maps it to the owner's user. To decide before
  module 3 (it is first needed for balances).
- **Cron:** moves to Spring `@Scheduled` in the BSS with IST times written out (old Phase 4). Each job switches in the same change that turns its
  Vercel cron off.

## 19. Definition of done for each module

- Every old action is in the module's table with its new path, and none is missing.
- BSS, BFF and UI follow the layers and the constants rule; no duplicate code.
- Tests pass, including the cross-user test. Totals match the old app on a copy of the data.
- Every screen of the module shows loading, data, empty and error states at phone, landscape and desktop widths.
- The module's route-guard row is in place (§6).
- Changelog line and status updated here.

## 20. Open questions for the owner

1. Admin: a user list, or adding and disabling users from the screen? Not in the old app (§6).
2. Agent access in the new stack (§18), needed from module 3.
3. Sign out everywhere (D11) as its own button (§5).
4. The new action names marked **proposed**.
5. Entry notes and owner comments in People look broken in the old app (handlers exist, router does not register them, §14). Fix the old app
   now, or only carry them into the new one?
6. The live BFF pointing at the live BSS (tunnel address, or a fixed one).
