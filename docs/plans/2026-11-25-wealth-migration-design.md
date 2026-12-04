# Wealth → Spring Boot (BFF + BSS) + Next.js UI — design and database plan

- **Date:** 2026-11-25
- **Status:** design for approval. Nothing here is built except what §2 marks as done.
- **Supersedes** [2026-11-25-springboot-migration-plan.md](2026-11-25-springboot-migration-plan.md) on one point: the old plan kept the old
  `/api/*` contract and switched routes one at a time. This design builds a **new GrowX-style API and a new UI together**, so there is no
  per-route switch; the cut-over is one planned data move (§8). Its Neon/Redis facts and risks still stand.
- **Rules that carry over:** [rules.md](../../rules.md) (transactions, balances, interest, offers, Production safety) is behaviour, not
  technology, so it applies to the new code unchanged.

## 1. What is being migrated

| | Today | Size |
|---|---|---|
| API | Node 20 on Vercel, one router function, 44 handlers | about 10.4k lines |
| UI | Vanilla JS: `app.js`, `offers.js`, `interest.js`, `style.css` | about 5.3k dense lines (`app.js` is 371 KB) |
| Database | Neon Postgres, 67 tables, 54 migrations (`0000`–`0053`) | schema already on the new Neon (§2) |
| Cache | Redis, per-user ledger 20 s, dashboard 120 s, snapshot 60 s | |
| Schedulers | Vercel crons: nightly interest 01:30 IST, job dispatch, 4 worker runs | |
| Users | `admin` and `user` roles; the admin picks the menus of `user` (`wealth_role_menus`) | |

## 2. Done so far (verified 2026-11-25)

- **New Neon** (`ap-southeast-1`, Postgres 18.7): schema `0000`–`0053` applied, 0 users, seed rows only. **New Redis:** shared with the games, no TLS.
- **wealth-common:** `Interceptor` (trace ids, public paths, Bearer JWT, user check, token `sv` must match the user's `sessionVersion`), `ThreadLocalDto`,
  `RequestHeaderUtil`, `NexusServiceClient`, `GenericAssembler`, `ApiResponseTemplate`, `RestControllerExceptionHandler`, login DTOs, JWT util, error
  codes (Wealth block 6001–6004), `KarthiLogger`. 22 tests.
- **wealth-bss:** Nexus cache in Redis, the **customers login module** (§11), `RequestContextServiceImple` (Redis first, database fallback). 26 tests.
- **wealth-bff:** the customers login layer (contract, controller, validator, single `WealthFeignClient`, Feign error handler). 9 tests.
- **wealth-ui:** `/login`, `/overview` (placeholder landing), session cookie handlers, BFF pass-through. Type-checks and builds.
- **Verified end to end** against the new database and Redis, through the UI's own endpoints (§11).
- **Not done:** every business module, the rest of the UI, jobs, the deploy settings for login (§11).

## 3. Target architecture

```
Browser ─► wealth-ui (Next.js, Vercel) ─► wealth-bff (Oracle VM) ─► wealth-bss (Oracle VM) ─► Neon Postgres (ap-southeast-1)
            │  httpOnly cookie holds the JWT   │  validates JWT            │  business rules, DAO,       └► Redis (TLS) request cache
            │  /api/* route handler adds        │  contract / controller /  │  jobs, provider calls
            │  Authorization: Bearer            │  validator / Feign client │  contract / controller / service / dao
```

- **Layers follow GrowX** (`growx-foundation` architecture and standards): BFF `contract → controller → validator → Feign client`; BSS
  `contract → controller → service interface → service impl → DAO interface → DaoImple → query constants`. One `WealthFeignClient` in the BFF and one
  constants file per project. Entities extend `GenericEntity`; DAO calls take one argument object (`PaginationDto`); no inline SQL; logging with
  `KarthiLogger`, no `{}` placeholders; comments at most 2 lines.
- **API rules (GrowX §16):** `POST` only, lowercase hyphenated URLs, `ApiResponse` envelope, `KarthiException` with an error code.
  BFF base `/wealth/api/v1/<module>/<action>`, BSS base `/wealth-service/api/v1/<module>/<action>` (the existing bases; the `-service` marker is already
  in the BSS base, so the module name carries no suffix: **decision D2**).
- **Auth:** login in the BSS verifies the existing scrypt hash (BouncyCastle is already a dependency), then signs an RS256 JWT
  (`sub` = `wealth_users.id`, claim `sv` = `session_version`). The Next.js route handler keeps it in an httpOnly, Secure, SameSite=Lax cookie and
  sends it as a Bearer token. The interceptor compares `sv` with the cached `sessionVersion`; logout, password reset and a role change bump
  `session_version` and call `evict(userId)`, which replaces the old cookie-session revocation.
- **Menus and roles:** the interceptor's `ThreadLocalDto.role` gates admin-only modules; menus come from `wealth_role_menus` and are a UI filter plus a
  server check per module (as today, `ROUTE_MENUS`).
- **Jobs:** `@Scheduled` in the BSS with IST times written out, on top of the existing Postgres job queue (`job_queue`, `scheduled_jobs`, advisory locks).
  One BSS instance runs them. A `wealth.scheduler.owner` switch stops the Node crons and the Spring jobs from both writing interest.
- **Providers (Exa, Massive, Groq, Gemini, NSE XBRL, Yahoo, mfapi, Tejhq, Fincrux, Angel One):** BSS only, keys server-side and still in `provider_api_keys`.
  Vercel's AI Gateway OIDC fallback does not exist off Vercel, so model calls need an explicit key (**D6**).
- **Cross-cutting:** security headers from `vercel.json` move to Next.js config and the BFF; CORS limited to the UI origin; PII (email) masked in logs;
  every write calls the existing `audit_log` / `api_audit` tables.

## 4. Modules, old routes, new base paths

Each module is one vertical slice: DAO and entities, BSS service, BFF contract and validator, UI screens, tests. Actions are listed from the old routes only;
each slice's own spec finalises them.

| # | Module (new base) | Old routes | UI screens | Tables |
|---|---|---|---|---|
| M1 | `auth` | auth, clear-session | login, register, reset, session | `users` (+ Redis rate limit) |
| M2 | `roles` | roles | Settings, roles and menus | `role_menus`, `users` |
| M3 | `accounts` | accounts, account-detail, balances, snapshot | Banks, account detail | `accounts`, `account_balances`, `account_subtypes`, `snapshots`, `data_version` |
| M4 | `transactions` | ledger, transaction-review, transaction-accept | Transactions, waiting for review | `transactions`, `payment_occurrences`, `category_symbols`, `templates` |
| M5 | `dashboard` | dashboard | Overview, alerts | reads M3, M4, M6, M7 |
| M6 | `investments` | holdings, positions, prices, valuation, refresh-market-prices, angel | Investments, Angel One, Other | `holdings`, `positions`, `instruments`, `instrument_prices`, `market_prices`, `price_history`, `investment_assets`, `broker_ledger` |
| M7 | `interest` | interest, interest-accrual, nightly | Interest | `interest_ledger`, `interest_links`, `interest_products`, `interest_rates`, `interest_statements` |
| M8 | `rewards` | rewards, account-offers, offer-earnings | Rewards, Account offers | `reward_balances`, `reward_events`, `reward_programs`, `account_offers`, `offer_uses` |
| M9 | `people` | loans (13 sub-routes), splits, lend-view | People, splits, **public** `/l/[token]` page | `people`, `person_aliases`, `person_entries`, `person_rollups`, `bill_splits`, `bill_split_shares`, `lend_requests`, `lend_comments`, `account_splits`, `account_split_balances`, `account_split_moves` |
| M10 | `obligations` | obligations, planned-bills | Subscriptions, alerts | `recurring_obligations`, `planned_bills`, `subscriptions` |
| M11 | `quality` | data-quality, reconcile, balancereview | Data quality | `data_quality_acceptances`, `sync_issues`, `audit_log` |
| M12 | `uploads` | uploads, email-imports | Upload | `upload_screenshots`, `email_imports` |
| M13 | `jobs` | jobs, jobs/*, backup | Jobs, backup | `job_queue`, `job_runs`, `scheduled_jobs`, `scheduled_job_runs` |
| M14 | `advisor` | stock-advisor/*, ai-data, providers, api-usage | Stock Advisor, AI data, API usage, Provider health | `stock_advisor_*` (14 tables), `provider_api_keys`, `api_audit` |

The table assignment is mine, from the names; it is checked when each slice is specified. Source size: M1–M5 and M6 about 1.8k lines, M7–M10 about 2.4k,
M11–M12 about 1.2k, M13 about 0.6k, M14 about 4.2k.

## 5. Database plan

**D-1. The schema does not change in this migration.** Platform and schema change together is the largest avoidable risk. The 67 tables, constraints
and migrations `0000`–`0053` move as they are; the new Neon already has them. Schema changes wait until after the cut-over.

**D-2. Who owns the schema.** Until the cut-over, `scripts/migrations` in the `wealth` repo stays the only DDL, applied with the repo's own
`migrations-lib` (the Neon websocket driver fails here, so plain TCP `pg` is used). At the cut-over Flyway takes over with a baseline at `0053`, and the
BSS refuses to start if the schema is behind. The BSS never runs DDL itself.

**D-3. Java mapping** (GrowX entity rules):

| Postgres | Java | Note |
|---|---|---|
| `uuid` | `String` | all Wealth ids are UUIDs; queries use `CAST(? AS UUID)` |
| `numeric(18,2)` and similar | `BigDecimal` | money stays decimal, never `double`; no minor-unit conversion (GrowX converts, Wealth does not) |
| `date` | `java.util.Date` | GrowX forbids `LocalDate` |
| `timestamptz` | `java.sql.Timestamp` | rendered in `Asia/Kolkata`; the JVM runs in UTC, so business dates are set explicitly |
| `jsonb` | `String` + Jackson | |

**D-4. Per-user ownership.** Every Wealth table is keyed by `user_id`. Every DAO query takes the user id from `ThreadLocalDto` (read from Redis),
never from the request body, and has `AND USER_ID = CAST(? AS UUID)`. Each module needs a test that user A cannot read or change user B's rows.
Postgres row-level security is not planned now.

**D-5. Rules that live in the data, ported as service rules and tested:**
- A new transaction is written to `transactions` only; balances and `accounts` are not touched ([rules.md](../../rules.md) §1).
- Balances written from screenshots are `reported`, never `verified`; `pending_reconciliation` is never used (§2).
- Interest is written only by the nightly job, one "interest this month" row per account (§2a).
- Offers and cashback: expected cashback is created by the app on accept; the real credit is matched, never double-counted (§2b).
- New transactions start `pending` until the owner accepts them; acceptance writes the balance.

**D-6. Redis.**

| Key | Owner | TTL |
|---|---|---|
| `wealth:nexus-requestContext:<userId>` | Nexus cache (user context) | 300 s |
| `wealth:dashboard:*`, `wealth:ledger:*`, `wealth:snapshots:*` | M5, M4, M3 read caches; a write clears them | 120, 20, 60 s as today |
| `wealth:rl:*`, `wealth:refresh-lock:*` | rate limit, refresh lock | as today |

The new Redis is shared with the games: only `wealth:*` keys are ever deleted, and no `FLUSH`. It has no TLS, so before real data reaches it Wealth moves to
its own TLS Redis (**D3**). The cache is never the source of truth; a Redis outage falls back to the database.

**D-7. Data move (cut-over, §8).** `pg_dump` the old database into the new one, then check every table: row counts, `SUM(amount)` on `transactions`,
`SUM(current_balance)` on `accounts`, interest ledger totals, reward balances, and the latest `data_version`. The old database is never written to; the
whole run is rehearsed first on a Neon branch of the new project.

**D-8. Indexes and performance.** No new indexes in the migration. The dashboard and ledger queries are timed against a restored copy; any index goes in
as a normal post-cut-over migration.

**D-9. Backups.** Neon history covers the first days; the existing backup job moves to the BSS and keeps writing to Vercel Blob through its REST API until
storage is decided (**D5**).

## 6. UI design

- **Stack:** Next.js 16, App Router, TypeScript, React 19 (already in the scaffold). No UI or state library until approved (**D8**); data fetching is a small
  typed `fetch` wrapper over the route handler.
- **Structure:**
  ```
  src/app/(auth)/login, register, reset
  src/app/(app)/overview, banks, investments, interest, rewards, people, offers,
               transactions, alerts, subscriptions, upload, stock-advisor, data-quality,
               settings, jobs, ai-data, api-usage, provider-health
  src/app/l/[token]            public lend page, no login
  src/app/api/[...path]/route.ts   adds Authorization from the httpOnly cookie, forwards to the BFF
  src/lib/api, src/lib/format (INR, IST dates), src/components/*
  ```
- **Look:** keep the current identity (dark `#101827`, "Karthi Portfolio", private ledger). Design tokens are extracted from `style.css` into CSS variables first.
  Mobile first: bottom navigation (Overview, Banks, Investments, Transactions, More), the other screens under More, as today. Every screen is checked at phone
  portrait and landscape, and at desktop width.
- **Menus:** the nav is built from the user's menus returned by `roles`; hidden menus are also blocked by the server.
- **Rules:** money shown with a clear status (verified, reported, estimate, stale); estimates are never shown as verified; reward points stay separate from net worth.
- **Hosting:** Vercel project `portfolio`, with the Next.js route handler as the only server that talks to the BFF. The browser never sees the BFF URL or the JWT.

## 7. Delivery order

Foundation first, then one slice at a time. A slice is done when the BSS tests (including the cross-user test), the BFF contract, the UI screens and the
parity check below all pass.

| Step | Scope | Done when |
|---|---|---|
| 0 | **Done 2026-11-25:** login and JWT, `WealthFeignClient`, BFF controller pattern, `ApiResponse` and error codes, UI shell login. **Still to do:** `WEALTH_JDBC_URL`/`REDIS_URL`/JWT deploy settings (§11), publish wealth-common from CI, fix `application.yml`, nav and layout. Original scope: login and JWT, `WealthFeignClient`, BFF controller pattern, `ApiResponse` and error codes, `WEALTH_JDBC_URL`/`REDIS_URL` deploy settings, publish wealth-common from CI, fix `application.yml`, UI shell (login, nav, layout) | login, refresh of the cached user, logout and a protected call work end to end |
| 1 | M1, M2, M3 | sign in, roles and menus, bank list and balances |
| 2 | M4, M5 | add a transaction, review and accept, Overview matches the old app |
| 3 | M6 | holdings, positions, prices |
| 4 | M7, M10 | nightly interest with the scheduler switch; bills and subscriptions |
| 5 | M8, M9 | rewards, offers, people, public lend page |
| 6 | M11, M12, M13 | data quality, uploads, jobs, backup |
| 7 | M14 | a Stock Advisor debate runs from start to finish |
| 8 | Cut-over (§8) | |

**Parity checks (business, not HTTP, because the contracts differ):** load the same copy of the data into the old app and the new stack, then compare per
module: net worth and each account balance, month and year spending, each interest accrual, each reward balance, each people balance, each holding's value.
Differences are fixed in the new code, never by editing data.

## 8. Cut-over and rollback

1. All slices accepted on a rehearsal copy; every parity check clean.
2. Freeze: Node app to read-only (maintenance page), Vercel crons off, `wealth.scheduler.owner=spring`.
3. Final dump into the new database, D-7 checks, BSS and BFF pointed at the new store, the new Redis cleared of `wealth:*` only.
4. Switch the domain to the new UI. Users sign in again (the old cookie is not valid); passwords and roles carry over.
5. **Rollback:** point the domain back at the Node app. The old database was not written to, so only data entered after step 4 is lost; if that window is longer
   than an hour, it is copied back by a reverse dump first.
6. Old app and old database stay read-only for two weeks, then are retired on the owner's say.

## 9. Risks

1. **Interest counted twice** if both schedulers run: the scheduler switch changes in the same step as the cron removal.
2. **Rounding:** JS `Math.round` is half-up toward +∞, `BigDecimal` rounding is explicit. Every rounding point is ported with a test from the old code.
3. **Time zones:** the JVM is UTC; every IST business date and month boundary is explicit.
4. **Latency:** the BSS (Oracle VM, region unknown) and Neon (Singapore) should be in the same region; checked before step 1.
5. **VM size:** BSS 400 MB and BFF 256 MB; the Stock Advisor and PDF reading may need more (step 7).
6. **Shared Redis without TLS** (D3).
7. **Scope size:** about 15.7k lines of dense JavaScript plus a full UI rewrite. The slice order lets each step ship and be accepted alone.
8. **Deploys** go through GitHub Actions via the relay; this laptop cannot reach GitHub or Maven Central directly (offline Maven works for local builds).

## 10. Decisions

| # | Decision | State |
|---|---|---|
| D1 | New GrowX-style API and a new UI together, no per-route switch | **decided** (built that way) |
| D2 | Module path without a `-service` suffix (`/wealth-service/api/v1/customers/users/...`) | **decided** (built that way) |
| D3 | Own TLS Redis for Wealth before the data move | open, recommended; the shared no-TLS Redis is used for test data only |
| D4 | Token lifetime | **decided**: 7 days, as the old cookie (`Max-Age=604800`); no refresh token. Set `JWT_ACCESS_TOKEN_LIFETIME_SECONDS=604800` |
| D5 | Backup storage after the move | open, recommended: keep Vercel Blob |
| D6 | Model calls without the Vercel AI Gateway | open, recommended: one explicit provider key |
| D7 | Schema frozen until the cut-over; Flyway from the baseline at `0053` | **decided** |
| D8 | UI libraries | **decided**: none so far (login uses Next.js and React only) |
| D9 | Production BFF/BSS pipeline from `main` | open; only `development` deploys today |
| D10 | Domain for the new UI | open: owner to name it |
| D11 | Logout: clear the cookie and cached user only (as the old app), or also bump `session_version` so the token stops working everywhere | open, recommended: bump on logout once there is a "sign out of all devices" wording in the UI; today a copied token works until it expires |
| D12 | Rate limit when Redis is down: skip it (as the old app) or refuse login | open, recommended: refuse once Wealth has its own Redis |

## 11. Login (customers module) as built

**Endpoints** (POST only; BFF `/wealth/api/v1/customers/users/...`, BSS `/wealth-service/api/v1/customers/users/...`)

| Action | Access | Result |
|---|---|---|
| `login` | public | `{token, expiresIn, user{id,email,role,menus}}` or an error code |
| `register` | public, needs the owner's secret key (`WEALTH_ACCESS_KEY`); refused when no key is configured | same as login |
| `me` | token | the signed-in user and menus (`null` = every menu) |
| `logout` | token | drops the cached user |
| `password/reset` | admin token | new hash, `session_version` + 1, cached user dropped: every older token of that user stops working |

**Rules carried over from the Node login:** email lowercased and trimmed; password 10–200 characters; scrypt hash `s1$salt$hash` (existing passwords keep
working: tested against a hash made by the Node app); 5 failed attempts per email and 20 per IP in 15 minutes (`wealth:rl:*`); the same error for a wrong
password and an unknown email (and a timing hash for the unknown one); only an admin resets a password.

**Layers:** BFF `IfCustomerUserContract` → `CustomerUserController` → `CustomerUserValidator` → `WealthFeignClient`; BSS `IfCustomerUserServiceContract` →
`CustomerUserServiceController` → `IfCustomerUserService` / `CustomerUserServiceImple` → `IfWealthUserDao` / `WealthUserDaoImple`; entity-to-DTO mapping with
`GenericAssembler`. Errors are `KarthiException` with a `BaseError` code; HTTP 202 with `status 0` for a refused business rule, 401 for a missing, wrong or
outdated token (from the interceptor, empty body).

**Token:** RS256, `sub` = `wealth_users.id`, claim `sv` = `session_version`, lifetime from `jwt.access-token-lifetime-seconds`. The interceptor refuses a token whose
`sv` differs from the cached `sessionVersion`.

**UI:** `/login`, `/overview` (placeholder). The Next.js server calls the BFF, keeps the token in an httpOnly, Secure, SameSite=Lax cookie and returns only the
user; `/api/bff/<module>/<action>` forwards later modules' calls with the token (login and register are not reachable through it).

**Verified (test data only, deleted afterwards):** unit tests (common 22, BSS 26, BFF 9) and a run of BSS + BFF + UI against the new database and Redis: wrong
key, duplicate, wrong password, lockout after 5, admin reset, old token refused after the reset, new password works, forwarded client IP reaches the limiter,
cookie flags, no token in the browser response, redirect when signed out, pass-through refuses login, register and `..` paths. **Not checked:** the login page
at phone and desktop widths in a real browser.

**Still needed before this runs on the Oracle server (the deploy workflow does not pass these yet):**
- `WEALTH_DB_USERNAME`, `WEALTH_DB_PASSWORD` (or the credentials inside `WEALTH_JDBC_URL`), `JWT_ACCESS_TOKEN_LIFETIME_SECONDS`.
- The JWT **private key** file mounted into the BSS container and `JWT_PRIVATE_KEY_PATH` set; it must pair with `public-key.txt` in wealth-common. The key is never in a repo.
- `WEALTH_ACCESS_KEY` for registration.
- The BFF needs `WEALTH_BSS_BASE_URL`; the UI needs `WEALTH_BFF_URL` (server only) and an HTTPS address for the BFF.
- Both services need `application.yml` fixed: the pending edit left `security-headers` outside `karthi:`, so wealth-common's security config cannot start them.
- wealth-common must be published before the BSS and BFF build in CI.
