# Wealth → Spring Boot + Wealth UI — migration plan

- **Date:** 2026-11-25
- **Status:** proposed. The decisions in §9 are still open unless marked *decided*.
- **Superseded in part (2026-11-25):** the approach and phases are now in [2026-11-25-wealth-migration-design.md](2026-11-25-wealth-migration-design.md); this file keeps the Neon/Redis facts and risks.
- **Scope:** move the backend from the Node/Vercel functions in this repo to `wealth-bff` + `wealth-bss` (Spring Boot), and the
  front end to `wealth-ui` (Next.js). The new Neon database and Redis are the target store. Data moves to them in Phase 7, not before.
- **Tracker:** route-by-route progress stays in `wealth-bss` → `docs/API_MIGRATION.md`. This file holds the plan and its decisions.

## 1. Starting point

**Live app (this repo)**
- Node 20 on Vercel Hobby, one function ([api/router.js](../../api/router.js)).
- About 85 routes in about 45 handlers, roughly 10.4k lines.
- Vanilla JS UI (`app.js`, `offers.js`, `interest.js`, `style.css`).
- Old Neon database with 55 migrations, applied by `migrate-db.mjs` in the Vercel build.
- Redis as a cache: ledger 20s, dashboard 120s, snapshot 60s.

**Vercel-only features the backend uses**

| Feature | Used for |
|---|---|
| Crons | nightly interest at 01:30 IST, job dispatch, 4 worker runs |
| `waitUntil` | `_lib.js` cache refresh, debate tasks |
| `@vercel/blob` | backups (`_backup.js`) |
| AI Gateway OIDC fallback | model calls when no key is set (`VERCEL_OIDC_TOKEN` exists only on Vercel) |
| `vercel.json` | `/l/:token` rewrite, security headers, 60s `maxDuration` |

**Already built**

| Repo | State |
|---|---|
| `wealth-bss` | **Reset 2026-11-25 to configuration only:** application class, `WealthJdbcConfiguration`, `DataSourceConfig`, `application.yml`, Actuator `/actuator/health`. The earlier auth, accounts and ledger code was removed on the owner's request and remains in git history. CI deploys `development` to the Oracle VM. |
| `wealth-bff` | **Reset 2026-11-25 to configuration only:** application class, `DataSourceConfig`, `application.yml`, Actuator health. The `/wealth/api/v1` to BSS proxy was removed and must be rebuilt in Phase 0. |
| `wealth-common` | Shared config, errors, logger. |
| `wealth-ui` | Next.js 16 scaffold with a BFF connectivity check. Vercel project `portfolio`, Git `akashkarthi11/wealth-UI`, production branch `main`, region `bom1`. |

**Found on 2026-11-25**
- All three Java repos have uncommitted work: the `com.growx.*` code copied into the BSS, and classes deleted from `wealth-common`.
- GrowX leftovers that Wealth does not use: the Nexus and Customers Feign clients, mTLS config, `GxsysApplicationConfig`, `SysBank` and `SysCountry`, Spring Batch, JWT.
- The READMEs say arm64 (Ampere) but CI builds amd64.

## 2. Target

```
Browser ─► wealth-ui (Next.js, Vercel) ─rewrite /api/*─► wealth-bff /wealth/api/v1 ─► wealth-bss /wealth-service/api/v1 ─► Neon + Redis
```

## 3. Rules for the whole migration

1. **No contract change.** Each route keeps its URL, method, request, response, `{error:"..."}` shape, role check and per-user ownership.
2. **One schema owner.** This repo's `scripts/migrations` and `migrate-db.mjs` stay the only DDL until Phase 7.
   - The BSS never runs DDL (`spring.sql.init.mode: never`).
   - At startup the BSS checks the applied migration version and refuses to start if the schema is behind.
3. **One scheduler owner.** Interest is written only by the nightly job ([rules.md §2a](../../rules.md)), so the Vercel cron and the Spring
   `@Scheduled` job never run together. The switch is `WEALTH_SCHEDULER_OWNER=node|spring`.
4. **One store while both backends serve traffic.** Node and the BSS use the same database and the same Redis, with the same cache keys and
   TTLs. A BSS write clears the keys Node reads.
5. **No test touches Production** ([rules.md §3](../../rules.md)). Parity and integration tests use a Neon branch.
6. **Move routes one at a time at the edge.**
   - This repo's `vercel.json` rewrites one migrated `/api/<route>` at a time to the BFF; everything else stays on Node.
   - Rolling back a route means removing its rewrite line.
   - The session cookie stays first-party, because Vercel proxies the request on the server side.

## 4. New database and Redis (created 2026-11-25 in Vercel project `portfolio`)

**What is there (env var names only, checked with `vercel env ls`)**
- A Neon integration with prefix `DB_URL_`:
  - pooled connection: `DB_URL_DATABASE_URL`
  - direct connection: `DB_URL_DATABASE_URL_UNPOOLED`
  - the `PG*` and `POSTGRES_*` parts
  - Neon Auth (`DB_URL_NEON_AUTH_BASE_URL`, `DB_URL_VITE_NEON_AUTH_URL`)
  - Neon Realtime (`DB_URL_NEON_REALTIME_URL`, `DB_URL_NEON_REALTIME_SECRET`)
- A new `REDIS_URL`.
- Every variable is set for **Preview and Production**, so both use the same database. There is no Development value.

**Verified 2026-11-25** (read-only check, then schema applied):

| Item | Finding |
|---|---|
| Postgres | 18.7, `ap-southeast-1` (Singapore), the same region as the old app's `sin1` functions; pooled host, `sslmode=require` |
| Neon Auth | 9 tables in `neon_auth`; Wealth does not use them |
| Schema | Migrations `0000_baseline` .. `0053_upload_screenshots_pdf` applied, 54 recorded, a re-run shows 0 pending; 68 tables in `public` |
| Rows | Seed rows only (12 account subtypes, 5 scheduled jobs, 1 data version); 0 users, no personal data |
| How it was applied | The repo's own `scripts/db/migrations-lib.mjs` over plain TCP `pg` on the direct host (same files, checksums and per-file transactions). `migrate-db.mjs` itself could not connect: the Neon websocket driver fails with a TLS error on this network. |
| Redis | Redis Cloud (`*.redis.io`), `redis://` **without TLS**, **shared with the games** (keys `growx:*`, `bfsave:*`) |

**Its role in this plan** (decided 2026-11-25: "use it")
- **BSS development uses it now.** Local runs and the Oracle VM `development` deploy use the new Neon and the new Redis.
  - The schema comes from this repo's migrations only (done 2026-11-25, see the table above). Later migrations are applied the same way:
    dry run first.
  - Test data only. No copy of personal financial data before Phase 7.
- **Live data stays on the old store until Phase 7.** Any route served to real traffic before then uses the old database and old Redis
  (rule 4). Otherwise rows and cache invalidation would be split across two systems.
- **Phase 7:** clear the test data out of the new database, then load the old database into it.
- **Redis is shared with the games.**
  - Every Wealth key keeps the `wealth:` prefix, as the Node app already does.
  - Never run `FLUSHDB`/`FLUSHALL`; clear only `wealth:*`.
  - Without TLS, cached ledger and dashboard responses cross the internet unencrypted. Before real data reaches it (Phase 7), move Wealth to a
    TLS Redis, or encrypt cached values.
- **Credentials.** Every `DB_URL_*` value and `REDIS_URL` is Sensitive in Vercel, so `vercel env pull` cannot read them.
  - The owner saved them in `~/.wealth-relay/neon-db.env`, outside every repo: `WEALTH_JDBC_URL` (plain `postgresql://` form, which the BSS
    prefixes with `jdbc:`), `WEALTH_DB_USERNAME`, `WEALTH_DB_PASSWORD`, `REDIS_URL`.
  - The assistant reads that file and never prints it.
- **The UI never connects to the database.** Persistence belongs to the BSS. The `DB_URL_*` variables live on the UI project only because the
  integration put them there. The BSS gets the database through its own CI secrets:
  - `WEALTH_JDBC_URL` in JDBC form: `jdbc:postgresql://<host>/<db>?sslmode=require`
  - on the `-pooler` host, if errors like "prepared statement S_1 already exists" appear, add `&prepareThreshold=0`
  - user and password go either in the URL, or in `WEALTH_DB_USERNAME`/`WEALTH_DB_PASSWORD`. The BSS deploy step does not pass those two yet.

**To fix on the `portfolio` project**
1. Preview shares Production's database. Turn on Neon preview branches, or remove the `DB_URL_*` variables from Preview.
2. Neon Auth and Realtime are turned on.
   - Wealth already has its own login, ported to the BSS, and two login systems would split the users.
   - Recommendation: leave Neon Auth unused or turn it off. Replacing the login would be a separate decision.
3. Region. The BSS on the Oracle VM talks to the database; the UI does not. The Neon region should match the VM's region.
   - A Neon project's region cannot be changed later.
   - If it is wrong, recreate it now while it is still empty.

## 5. Phases

Line counts are approximate source lines in this repo. The code is dense, so they understate the size.

| # | Phase | Scope | Done when |
|---|---|---|---|
| 0 | Foundation | GrowX leftovers and the first code removed (2026-11-25, configs only kept). Request interceptor and Nexus cache added 2026-11-25 (JWT check, cached user context; see the BSS tracker). Still to do: rebuild the BFF proxy and login (nothing issues a JWT yet; the old scrypt/`wealth_session` cookie scheme is not what the interceptor checks); one image architecture; HTTPS for the BFF; route guard (`_roles.js` menus to a Spring interceptor); shared error shape; Redis cache layer with matching keys; parity harness; `/api/health`; new Neon gets the schema from `migrate-db` and test data | Harness runs in CI; auth passes parity |
| 1 | Core money | accounts, account-detail, ledger (cursor, reward enrichment, external refs, delete), balances, snapshot, dashboard, transaction-review/accept, holdings, positions, prices, valuation, FX (about 1.8k) | Each route passes parity, its rewrite is switched, and the rollback line is ready |
| 2 | Cash flow | interest/*, interest-accrual, obligations, planned-bills, rewards/*, account-offers, offer-earnings, splits/*, loans/* (13 sub-routes), public `lend-view` and `/l/:token` (about 2.4k) | Same as above |
| 3 | Operations | reconcile, data-quality, balance review, email-imports, uploads (screenshots and PDF with Gemini), roles, backup (about 1.2k) | Same as above |
| 4 | Automation | Spring `@Scheduled` with IST times written out; the Postgres job queue moves as it is (`FOR UPDATE SKIP LOCKED`, advisory locks); `waitUntil` replaced by a bounded executor (about 0.6k) | `WEALTH_SCHEDULER_OWNER=spring` is flipped in the same change that removes the Vercel crons |
| 5 | Stock Advisor and providers | debate start/worker/resume/queue, schedule, data-collection, ai-data, providers, api-usage, Angel; Exa, Massive, Groq, Gemini, NSE XBRL, Yahoo, mfapi, Tejhq, Fincrux (about 4.2k) | AI Gateway works with `AI_GATEWAY_API_KEY` only; a debate runs from start to finish |
| 6 | Backend cutover | All `/api/*` goes to the BFF; the Node functions stay idle for 2 weeks, then are removed | No Node route is still being called |
| 7 | Data move | Freeze writes; clear the test data out of the new database; `pg_dump` the old database into it; check row counts and money totals table by table; point the BSS `WEALTH_JDBC_URL`/`REDIS_URL` at the new store; delete only `wealth:*` keys from the new Redis (it is shared); Flyway baseline at the last Node migration, after which the BSS owns DDL | Totals match the old database; the old database is kept read-only for a set period |

**Tests for every route**
- JUnit tests, plus a cross-user access test.
- Scenarios ported from the 86 Node test files.
- Testcontainers Postgres replaying the same SQL migrations. This is a new dependency; see §9.

## 6. UI track (alongside, starting after Phase 1)

- Build `wealth-ui` one module at a time, mobile first:
  1. login
  2. dashboard
  3. transactions and review
  4. accounts
  5. holdings
  6. interest
  7. bills and obligations
  8. rewards and offers
  9. splits and loans, plus the public lend page
  10. data quality and uploads
  11. Stock Advisor
  12. jobs and provider health
  13. roles admin
- Next.js `rewrites` send `/api/*` to the BFF, so cookies stay first-party.
- The old UI stays live until every screen is accepted; then the domain moves.
- Doing the backend first means the UI never blocks the Spring Boot cutover.

## 7. Main risks

1. **Interest counted twice** if both schedulers run. Prevented by rule 3.
2. **Rounding differences.** JS `Number`/`Math.round` (half-up toward +∞) don't behave like `BigDecimal`. Rounding must happen at the same
   points; the parity tests will catch differences.
3. **Latency.** Today the function (`sin1`) sits next to the database. The VM, the old database and the new database must be in one region.
4. **Time zones.** The JVM runs in UTC, so every IST business date must be written out explicitly.
5. **Small VM.** The BSS has 400 MB and the BFF 256 MB. Debates and PDF parsing may need more.
6. **Deploys only through GitHub Actions via the relay.** Deploy feedback comes only from the relay's `status` action.
7. **Preview writes to the new Production database** until §4 item 1 is fixed. This matters from Phase 7 on.
8. **The new Redis has no TLS and is shared with the games** (§4). A flush would wipe game data, and cached money data is unencrypted on the
   wire.
9. **No local Java build path.** Maven is not installed, and Maven Central and Apache downloads fail at TLS from this laptop. Builds run in
   GitHub Actions, or in Docker once a Maven image is available.

## 8. Not in scope until asked

- Production deployment of the BFF and BSS. Only `development` deploys today.
- Removing this repo's Vercel project.
- Any change to the old Production database.

## 9. Decisions

| # | Question | Recommendation | State |
|---|---|---|---|
| 1 | Where does `wealth-ui` run? | Vercel | *decided*: project `portfolio` |
| 2 | Public HTTPS for the BFF | Domain plus Caddy on the Oracle VM (alternative: Cloudflare Tunnel) | open |
| 3 | Cutover style | One route at a time through `vercel.json` rewrites | open |
| 4 | Schema owner until Phase 7 | This repo's `migrate-db`; Flyway from Phase 7 | open |
| 5 | Backups | Keep Vercel Blob (REST API with a token) until storage moves | open |
| 6 | Production pipeline for BFF/BSS | Plan it before Phase 6 | open |
| 7 | Testcontainers in `wealth-bss` | Allow | open |
| 8 | Uncommitted GrowX-common refactor in the Java repos | Its owner decides; untouched until then | open |
| 9 | Role of the new database and Redis | BSS development uses it now; live data moves in Phase 7 | *decided* 2026-11-25 |
| 10 | Neon Auth and Realtime on the new database | Do not use; keep the Wealth login | open |
| 11 | New Neon region | Same region as the Oracle VM | Neon is `ap-southeast-1` (verified); Oracle VM region still unknown |
| 12 | Redis for Wealth | Own TLS Redis before Phase 7; until then the shared one with the `wealth:` prefix and no flush | open |
