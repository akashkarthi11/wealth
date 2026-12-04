# Nexus read cache, refreshed through Kafka

- **Date:** 2026-11-27
- **Status:** draft for the owner's review. **No code is written until the decisions in section 9 are answered.**
- **Owner request (2026-11-27), in the owner's words, tidied:** Redis is touched only by the BSS **nexus** API. An expensive read, for example the total
  balance, should not query the tables on every call. The nexus asks **Kafka** to fetch it: the nexus reads the database and puts the result in **Redis**
  under a key. An API call with that key reads Redis. When the data is older than a set time (10 to 15 seconds), the call asks Kafka to fetch again, the same
  way. A **refresh button on the dashboard** does the same through Kafka at once (a hard refresh). The 10 to 15 second time is set by an **admin in the
  Kafka section of Environment config**.
- **Builds on:** [Angel One integration plan](2026-11-26-angel-one-integration-plan.md) (Connections, `WEALTH_CONFIG_KEY`) and the Environment screen
  (Redis and Kafka cards, Active / Inactive switch, 2026-11-27).

## 1. What exists today (verified in the code, 2026-11-27)

| Part | Today |
|---|---|
| Total balance | Computed **on every call** in the BSS `AccountsServiceImple` (the Overview list adds up each account's latest balance) from the account and balance tables. The UI shows `data.totals` from `accounts/list`. |
| The nexus package | Only `IfRequestHeaderService` / `RequestHeaderServiceImple`: `getCacheData`, `setCacheData` (Redis expiry 300 s) and `removeCacheData`, keyed `wealth:nexus-<key>`. Used for the request-context cache (user id, role). |
| Other Redis users | `LoginRateLimiter` (login attempt counters) and `BrokerSyncServiceImple` (the daily-sync lock) call Redis **directly**, not through the nexus. See D4. |
| Kafka | Five topics exist on Aiven (`wealth.customer-events`, `wealth.money-events`, `wealth.market-data`, `wealth.alerts`, `wealth.dead-letter`). The BSS has the settings and an Environment card, but **no producer and no consumer yet**. |
| Switches | Environment cards for Redis and Kafka have an Active / Inactive switch (in BSS memory). |

## 2. How it works (stale while it refreshes)

Two times, not one:
- **Refresh time** (the owner's 10 to 15 s): after this age the data is **stale**: it is still returned, and a refresh is requested.
- **Expiry** (a Redis key lifetime, for example 5 minutes): after this the key disappears.

A cached value is stored as `{ data, fetchedAt }` under a key such as `wealth:nexus-totals:<user id>`.

1. **Read** (an API call with a key): the nexus reads Redis.
   - **Fresh** (age under the refresh time): return it. Nothing else happens.
   - **Stale** (older than the refresh time): return it **now**, and ask Kafka for a refresh of that key.
   - **Missing**: read the database once, store it, return it (D2).
2. **Refresh request** (Kafka): a small message `refresh` with the key, who asked and whether it is forced. It goes to `wealth.money-events` with the header
   `eventType = cache.refresh` and the cache key as the message key (so one key always lands in the same partition, in order). D5.
3. **The consumer** (in the BSS nexus): takes the message, reads the database, writes `{ data, fetchedAt = now }` to Redis. A burst of requests for the same
   key makes one refresh, not many: a short lock key in Redis (`wealth:nexus-lock:<key>`, a few seconds) is taken before a request is sent, and the consumer
   skips a refresh made after the request was sent.
4. **Hard refresh** (the dashboard button): a `POST` that sends the same message with `forced = true` (age is ignored) and returns at once. The page then
   asks again after a short wait until `fetchedAt` is newer, and shows "updating" meanwhile.
5. **Writes**: when a user changes data that a cached key is built from (for example a balance), the key is refreshed or removed so the user sees their own
   change at once (D8).

## 3. The refresh time setting (admin, Kafka section of Environment)

- A number box **"Data refresh time (seconds)"** on the **Kafka card**, default 10, allowed range proposed **5 to 60** (D3).
- Saved by an admin with the existing Environment admin check, used at once.
- **Persistence needs a database change:** `wealth_settings` only allows the keys `ui_to_bff`, `bff_to_bss`, `redis`, `kafka`. Saving this number (and the
  Active / Inactive switch, which is in memory today) needs one more allowed key, a small additive migration (the next free migration number, `0061` today). Without it the number
  returns to the default when the BSS restarts. **Needs the owner's approval and a snapshot first.**

## 4. Layers

| Layer | Work |
|---|---|
| **wealth-common** | `ConnectionDto` / `ConnectionRequestDto` gain `refreshSeconds`; a `CachedValueDto` wrapper (`data`, `fetchedAt`, `stale`). A new error code only if needed (D9). |
| **BSS nexus** | `IfNexusCacheService`: `read(key, loader)` as in section 2; the Kafka producer; a `@KafkaListener` consumer (group `wealth-nexus`) that runs the loader and writes Redis; the lock. The loaders are plain methods, for example `totals(userId)`, so `AccountsServiceImple` stops computing totals on every call. |
| **BSS accounts** | `accounts/list` reads the totals through the nexus. New `accounts/refresh` (hard refresh). |
| **BSS environment** | A route to set and read the refresh time, shown on the Kafka card. |
| **BFF** | Pass-through routes for `accounts/refresh` and the refresh-time setting. |
| **UI** | A **Refresh** button on the Overview / dashboard with "Updated 8 s ago" and an "updating" state; the Kafka card gets the number box. |

## 5. When Kafka or Redis is off or down

- **Redis Inactive or down:** the nexus uses its **internal (in-memory) cache** with the same keys, time to live and eviction (owner rule 10a, 2026-11-27); login limits
  and the sync lock also work in memory. It is per BSS instance, so a second instance may be briefly behind. Nothing breaks.
- **Kafka Inactive or down** (the switch, or Aiven unreachable): a stale value is refreshed **inside the BSS** on a background thread instead of through
  Kafka, or the request reads the database directly (D6). The dashboard never shows an error because Kafka is down.
- A failed refresh leaves the old value in place and is retried by the next stale read.

## 6. Security and privacy

- **The key is built on the server** from the signed-in user's id (from the token), never taken from the request, so one user can never read another's
  cached totals. A client may only say *which* cached thing it wants (for example `totals`), never a full key (D7).
- Values are personal financial data in Redis: short expiry, no logging of values, Redis stays private-network only.
- A rate limit on hard refresh per user (for example once every 5 seconds) so the button cannot flood Kafka (D10).
- Passwords and keys never travel in the Kafka message (only the cache key and a flag).

## 7. Tests

- Unit: fresh returns without a request; stale returns the old value and sends **one** request for many calls; missing reads the database; forced ignores the
  age; the lock prevents a flood; Kafka off falls back; Redis off reads the database; a key is built per user; the refresh time is range-checked.
- The consumer: writes `fetchedAt`, skips an older request, a failure keeps the old value.
- A local run against the Aiven Kafka (reachable from this laptop with the CA file), then the same on the BSS VM after a deploy.

## 8. Steps and approval gates

| # | Step | Approval |
|---|---|---|
| 1 | Plan reviewed, decisions D1 to D12 answered | owner |
| 2 | Migration draft (next free number) (allowed settings key for the refresh time) reviewed; snapshot, then applied | **yes** (database change) |
| 3 | Common, BSS (nexus, consumer, accounts), BFF, UI built and tested locally | no |
| 4 | Local run with the real Kafka and Redis | no |
| 5 | Commit and push (common first; the BSS and BFF pushes start deploys) | **yes** |
| 6 | **Raise the BSS container memory limit** before deploying (see risks) | **yes** (server change) |
| 7 | Deploy BSS, then BFF, then UI to Vercel; live check of the Refresh button | **yes** |

## 9. Risks

| Risk | Mitigation |
|---|---|
| The BSS container is at **94 %** of its 400 MB at peak (load test), and a Kafka consumer and producer add memory | raise the container limit (about 480 MB) before deploying; measure after |
| Kafka adds delay and a second thing that can fail, for work one BSS could do in memory | fall back inside the BSS (section 5); keep Kafka for what it is good at |
| Stale data shown up to the refresh time plus the refresh delay | say so on screen ("Updated 8 s ago"); hard refresh; refresh on write (D8) |
| The Aiven free plan: 2 partitions per topic, 3-day retention, 5 topics | the refresh messages are tiny and short-lived; no new topic is needed (D5) |
| A burst of identical refresh requests | the lock key and the consumer's skip rule |

## 10. Decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| D1 | First thing to cache: the Overview **totals** (net worth, cash, investments), then the same pattern for other heavy reads? | Yes, totals first |
| D2 | On a **missing** key, read the database once and wait (slower first call), or return "loading" and wait for Kafka? | Read once and return (the first call is never empty) |
| D3 | Admin refresh time: default 10 s, allowed 5 to 60? | Yes |
| D4 | Move the login limiter, the request-context cache and the sync lock **behind the nexus** too, so Redis is reached only there, as you said? | Yes, in a second step: first the totals, then move these three |
| D5 | Send refresh messages to the existing `wealth.money-events` with `eventType = cache.refresh` (no new topic; the free plan has no room for one)? | Yes |
| D6 | If Kafka is off or down: refresh inside the BSS on a background thread, or read the database directly? | Background thread inside the BSS |
| D7 | The client sends only a name (`totals`); the server builds the key from the user id? | Yes, required |
| D8 | After a user's own change, refresh or remove that cached key at once? | Yes |
| D9 | Error code if a refresh cannot be requested: reuse an existing one or add a new one in common? | Add one, named for it |
| D10 | Hard refresh limited to once every 5 seconds per user? | Yes |
| D11 | A new migration (next free number) so the refresh time (and the on/off switch) survive a restart? | Yes, with a snapshot first |
| D12 | Raise the BSS container memory limit to about 480 MB before this goes live? | Yes |

## 11. Which current APIs need it (survey of the code, 2026-11-27)

Every query from the BSS VM to Neon costs about **54 ms** (measured round trip) and the queries of one call run one after another, so the database time of a
call is roughly its query count times 54 ms. These are estimates from the code, not timings of the live APIs.

| API (BFF path under `/wealth/api/v1`) | Who calls it, how often | Queries per call | Per user or shared | Changes when | Verdict |
|---|---|---|---|---|---|
| **`accounts/list`** (the Overview totals: net worth, cash, investments, by bank) | Overview page and Banks page, on every load and reload | **4** (subtypes, latest balances, holding values with a join, accounts), then adds up in memory: about 220 ms of database time | per user | a balance is saved, Angel One fetch runs (daily and manual), an account changes | **First target, with Kafka refresh** (this is the "total balance" you described) |
| **`customers/users/me`** | **Every page render** (the layout asks for the signed-in user once per request) | 1, or 2 for a non-admin (the role's menus): about 55 to 110 ms | per user | role or menus change, password reset | **Highest frequency.** Cache per user, refresh by an event (role or menu change), not by age |
| **`investments/list`** | Investments page | 1 (a join of holdings, instruments, prices), then adds up gain in memory | per user | Angel One fetch, a price change | **Second target, with Kafka refresh** (grows with the number of holdings) |
| **`accounts/detail`** | Bank detail page, one account | **5 to 6** (account, history, subtypes, holding values, splits) | per user and account | a balance or split is saved, a fetch | **Third target**, key per account |
| **`menus/list`** | exists in the BSS and BFF; the UI currently takes the menu from `me` | 2 (all menus, the role's menus) | per role | an admin edits menus or roles | Cache per role, refresh by an event |
| **`accounts/subtypes`** (and `subtypesByCode()` used inside `list` and `detail`) | inside two of the calls above | 1 | **shared by everyone** | almost never | Cache **globally** with a long expiry; no Kafka needed. It removes 1 of the 4 queries from `accounts/list` |
| `accounts/splits/list` | not called directly by the UI today | 2 to 3 | per user and account | splits change | Not now (covered by `detail`) |
| `admin/roles/list` | Settings > Menus by role | 1 + **one count query per role** (a loop) | shared, admin only | roles change | No cache (rare, admin only). Worth removing the loop later |
| `admin/users/list`, `admin/records/list`, `admin/connections/list` | Settings screens | 1 each | admin only | when edited | No cache |
| `admin/environment/*`, `admin/connections/test` and `fetch` | Settings screens | live probes of Redis, Kafka, Postgres, Angel One | n/a | n/a | **Never cache**: they exist to check the live state |
| `customers/users/login`, `register`, `logout`, `password/reset` | sign-in screens | writes and the limiter | n/a | n/a | Never cache |
| `health` | Vercel health route, probes | 1 database check | shared | n/a | Could be cached 5 to 10 s, but that would hide an outage; leave as it is |
| Interceptor request context (every request) | every authenticated call | 0 when the 5-minute Redis cache has the user, else 1 | per user | role or session change | Already cached; moves behind the nexus in step 2 (D4) |

**Order proposed:** (1) `accounts/list` with the Kafka pattern, together with the global subtypes cache; (2) `me` with event refresh, since it runs on every
page; (3) `investments/list`; (4) `accounts/detail`.

## 11. Built locally (2026-11-27, owner asked: "do kafka redis changes in listed apis")

Step 3 of section 8 only, with the recommended defaults of section 10. Nothing is committed, pushed or deployed, and **no migration is applied**.

- **Read cache:** `accounts/list` (the Overview totals) and `investments/list` are read through `IfNexusReadService` (fresh under the refresh time, stale after it, missing reads once, key `wealth:nexus-<name>:<user id>` built on the server). Both answers carry `fetchedAt` and `stale`.
- **Refresh buttons:** new `accounts/refresh` and `investments/refresh` (hard refresh, once every 5 s per user); the UI shows "Updated 8 s ago" and a Refresh button on Overview, Banks and Investments.
- **Kafka:** `IfNexusEventService` publishes the refresh request to `wealth.money-events` (`eventType = cache.refresh`, key = cache key) and its consumer (group `wealth-nexus`) runs it. It is used only while Kafka is Active, configured and the consumer has partitions; otherwise (or if the send fails) the BSS refreshes by itself on a background thread (D6).
- **Redis off or down:** the internal cache answers (`IfNexusCacheService`, rules 10a).
- **After a broker fetch** the owner's cached reads are dropped, so they see the new holdings at once (D8, first part).
- **Refresh time:** the Kafka card has a number box (5 to 60, default 10), route `admin/environment/kafka/refresh-time`, error 6025. **Kept in BSS memory only** until the migration below is approved: a restart returns it to 10.
- **Not done yet:** a local run against the real Aiven Kafka (this laptop cannot reach it), the BSS container memory limit (D12), and every push or deploy.

Draft migration for the refresh time and the two switches (next free number is now **0062**; 0061 is the API usage table). Not a file in `scripts/migrations`, so the Vercel build cannot apply it by accident. Needs the owner's approval and a snapshot first:

```sql
-- allow one more settings key, nexus, whose value is the refresh time in seconds
ALTER TABLE wealth_settings DROP CONSTRAINT IF EXISTS wealth_settings_key_check;
ALTER TABLE wealth_settings ADD CONSTRAINT wealth_settings_key_check
  CHECK (setting_key IN ('ui_to_bff', 'bff_to_bss', 'redis', 'kafka', 'nexus'));
```
(The real constraint name and the Active / Inactive switch columns are to be read from migration 0055 before the file is written.)
