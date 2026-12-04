# Kafka and Redis: background saves and fast reads

- **Date:** 2026-11-26, draft for the owner's review
- **Asked for:** save to the database in the background through Kafka, keep the data in Redis so GET APIs answer fast, and stop counting table rows on
  every request.
- **Builds on:** [data layer](README.md#built-so-far-data-layer) (entities, DAOs, DaoImples), design D-6 (Redis keys) and D3 (own TLS Redis),
  the GrowX Kafka rules in `.claude/skills/create-kafka` and `growx-foundation/references/kafka-topics.md`.
- **What exists:** the BSS already has `spring-kafka` and `spring-boot-starter-data-redis`. `application-prod.properties` (uncommitted) has the Kafka
  connection (`SASL_SSL`, SCRAM, set through `KAFKA_BOOTSTRAP_SERVERS`, `KAFKA_USERNAME`, `KAFKA_PASSWORD`, `KAFKA_CA_PATH`), and
  `KafkaConnectionTest` sends one message and reads it back when those variables are set. Nothing produces or consumes yet.

## 1. The idea in one picture

```
WRITE (owner presses a button)            WRITE (agent, import, job)                 READ (GET-type API)
 BSS service                                BSS service                                BSS service
  1. save to DB (transaction)                1. check, then publish a command           1. read Redis  ── hit ──► answer
  2. publish "changed" event                 2. answer 202 + requestId                  2. miss: build from DB once,
  3. answer with the saved row                      │                                        write Redis, answer
        │                                           ▼
        ▼                                    Kafka  wealth.cmd.*
 Kafka  wealth.evt.*                                │ consumer (BSS)
        │ consumer (BSS)                            ▼
        ▼                                    save to DB (idempotent) ──► publish "changed" event
 update the Redis fields that changed                      │
 of that user (recompute, not +1)                   ▼
                                             update only the Redis fields that changed
```

The database stays the source of truth. Redis is a read model that can always be rebuilt from it. Kafka carries two kinds of message:
**commands** (do this write later) and **events** (this changed, refresh the cache).

## 2. What goes in the background, and what does not

Saving **everything** in the background (answer first, write later) is not recommended for this app. `rules.md` and the old code expect the owner to
see the result of a money write at once (a recorded transaction is verified by its reference, Accept writes the balance, a balance cannot move back in
time, an external reference is refused when already used). A write that is acknowledged and then fails later would show money that is not saved.
So the split is by caller:

| Path | Who | How | APIs (IDs from [api-list.md](api-list.md)) |
|---|---|---|---|
| **A. Save now, refresh in the background** | the owner pressing a button | DB transaction first, then an event; the answer carries the saved row; Redis is refreshed by the consumer | CUS-02, CUS-05, CUS-06, ADM-02, ACC-04, ACC-05, ACC-06 (owner), TXN-02, TXN-03, TXN-05, TXN-06, TXN-07, INV-03, INT-03, OBL-03, RWD-04 to RWD-13, PPL-02 to PPL-15, QLT-02 to QLT-04, JOB-02, JOB-03 |
| **B. Save in the background** | agents, bulk imports, system work | command on Kafka, answer 202 with a `requestId`, a consumer saves to the DB | ACC-06/08/09 (agent), TXN-08/09/10 (agent), INV-02, INV-04, INT-02, RWD-02, RWD-03, UPL-03, UPL-04, UPL-05, ADV-02, ADV-06, ADV-09, ADV-13, and the jobs INV-06, INT-04, JOB-04, ADV-10, ADV-14 |
| **C. Only read** | everyone | Redis, rebuilt from the DB on a miss | every list, view and detail API |

Rule of thumb: **if a person is waiting for the saved row, save now (A); if a program is sending data, queue it (B).** Moving an API between A and
B later is a one-line change in its service, because both paths end in the same service method.

**Why B is safe:** each B write already has a natural key that stops a repeat (`wealth_account_balances` `(account_id, as_of)`,
`wealth_instrument_prices` `(instrument_id, as_of, source)`, `wealth_transactions` `(user_id, external_ref)`, `wealth_email_imports`
`(user_id, provider, message_id)`), and the old code already uses `ON CONFLICT DO NOTHING` for them. A redelivered message therefore stores nothing
twice. The four tables with no such key (`wealth_account_offers`, `wealth_lend_requests`, `wealth_person_rollups`, `wealth_reward_events`,
[db-review.md](db-review.md) §1) are all path A.

## 3. Kafka

### Topics

Names are kept in configuration (`kafka.topic.*`) and bound by logical key, as the GrowX catalogue does; no service writes a topic name literally.

| Logical key | Topic | Key | Producer | Consumer | Purpose |
|---|---|---|---|---|---|
| `cmd-accounts` | `wealth.cmd.accounts` | `userId` | accounts service (path B) | accounts consumer | agent balance, split balance, split move |
| `cmd-transactions` | `wealth.cmd.transactions` | `userId` | transactions service | transactions consumer | assign, duplicate, email import |
| `cmd-investments` | `wealth.cmd.investments` | `userId` (prices: `instrumentId`) | investments service | investments consumer | holdings, prices |
| `cmd-uploads` | `wealth.cmd.uploads` | `userId` | uploads service | uploads consumer | sheet save, screenshot reading |
| `cmd-advisor` | `wealth.cmd.advisor` | `userId` | advisor service | advisor consumer | agent report, debate start and resume |
| `evt-changed` | `wealth.evt.changed` | `userId` | every service after a DB commit | cache consumer | "this user's data of kind X changed" |
| one `.dlt` per topic | `<topic>.dlt` | same | the error handler | read by an admin screen | messages that failed all retries |

One `evt-changed` topic with a `kind` field (not one topic per module) keeps the broker small: a managed Kafka usually limits topics and partitions.
Partitions: start with 3 each; the key is the user, so one user's messages are always handled in order.

### Message envelope (all topics)

```
eventId       UUID, unique per message: the idempotency key
type          for example account.balance.record, or changed
version       1
userId        UUID of the owner (never an email)
actor         owner, agent or cron  → becomes wealth.actor when the DaoImple writes
occurredAt    ISO-8601
requestId     UUID, only on commands: the UI and agents poll it
payload       the request DTO of the API, or {kind, ids} for changed
```

No tokens, passwords, API keys or unmasked email addresses in a payload (create-kafka rules; M13, M14). Payloads are the DTOs from
[dtos.md](dtos.md); the consumer reads them as the same classes the API accepts.

### Consumers

- A consumer only reads the message, checks it, and calls the **same service method** the API calls; it holds no business logic.
- **Kafka is not a trust boundary:** the service re-checks ownership (every DAO query already filters by `userId`) and state. A message never grants
  permission.
- **Idempotent:** the hourly bucket `wealth:evt:<yyyyMMddHH>` in Redis (25 hours, one hash per hour to save memory) is checked first with `HSETNX`; the DB natural keys are the second guard. Redelivery applies the
  effect once (a test per consumer proves it).
- **Retries:** 3 attempts with growing delay (1 s, 5 s, 30 s) for temporary errors (database or Redis down); a message that fails a business rule or
  the last attempt goes to `<topic>.dlt` and the `requestId` status becomes `failed` with the error code.
- **Offsets:** committed after the DB write, so a crash re-delivers instead of losing.
- Implemented with `@KafkaListener` and Spring's error handler and dead-letter publisher. This differs from GrowX's manual poll loop; Spring's is
  simpler and already on the class path. Confirm in §9.
- **Switch:** `kafka.enabled` (default off locally, on in prod). Off means path B runs synchronously in the caller's thread and events call the cache
  code directly, so the app works on a laptop with no broker.

### Request status (for path B)

`POST` answers `202` with `{requestId}`. The status sits in Redis at `wealth:req:<requestId>` (`pending`, `done`, `failed` plus the error code and
the saved ids), kept 1 hour, and is read by a small `status` API. The UI shows "saving" and, for the owner, reloads the list when it is `done`. Agents
poll it or ignore it.

## 4. Redis read models

The BSS builds the cache from the DAOs ([entities](entities.md), already built for admin and accounts). A consumer of `evt-changed` updates only what
the changed `kind` and ids affect.

### Design: each fact stored once, views composed on read

Memory is the scarce thing and the BSS CPU is not, so the cache keeps **one copy of each fact** and the BSS assembles the screens from them. The
Overview, the accounts overview and the account-detail header all need the same accounts and balances; they are not three cached blobs but three
compositions of the same two hashes.

1. **Hashes, one field per row.** An account is one field of one hash, so a change is one `HSET`, not a rebuild of a whole list. Small hashes use
   Redis's compact encoding (listpack), which costs far less than separate keys or one big JSON string.
2. **Rows as positional JSON arrays** (`["HDFC","Savings","savings","••9498","INR","active"]`), with no field names. The column order is defined once in
   one mapper class. This is roughly 60% smaller than named JSON.
3. **Lists as an index plus rows:** a sorted set of ids (score = date) and a hash of the rows, capped at the newest 200 transactions. Pages 1 to 7
   come from Redis; older ones use the keyset index in the DB.
4. **Sliding expiry:** a read refreshes the key's TTL (`GETEX` / `HGETEX`), so data in use stays and data nobody reads expires on its own. This gives
   LRU-like behaviour under `noeviction`.
5. **Per-field expiry** (`HEXPIRE`, Redis 7.4 and later; the server is 8.8) for cold per-account detail: one hash, each account's detail expires on its
   own after 1 hour. One key instead of one per account. Confirmed with a probe key in step 1.
6. **Bucketed event ids:** done-event ids go into one hash per hour (`wealth:evt:<yyyyMMddHH>`, expires after 25 h), not one key per event.
7. **One round trip per read:** the BSS pipelines the few `HGETALL` and `GET` calls a screen needs.
8. **Known key names, no scanning:** every key is built from the user id and a constant, so invalidation deletes exact keys. `KEYS` is never used and
   `SCAN` only in the admin drift job.

| Data | Redis structure and key | Field / member and value | Updated by (`kind`) | TTL |
|---|---|---|---|---|
| Account types | string `wealth:ref:subtypes` | positional arrays, all 12 | never (reference data) | 24 h |
| Roles | hash `wealth:ref:roles` | role → `menus` and user count | `role` | 24 h |
| Accounts | hash `wealth:u:<uid>:acc` | accountId → positional array (bank, name, subtype, masked, currency, status, FD terms) | `account`: re-read that row, `HSET` one field | 6 h sliding |
| Latest balances | hash `wealth:u:<uid>:bal` | accountId → `amount\|status\|asOf` | `balance`: one field | 6 h sliding |
| Summary and counts | hash `wealth:u:<uid>:sum` | name → value (§5) | any money kind: recompute, one `HSET` | 6 h sliding |
| Transactions | sorted set `wealth:u:<uid>:tx` and hash `wealth:u:<uid>:txr` | txId (score = date) → positional row; newest 200 | `transaction`: add or remove one | 6 h sliding |
| Pending review | set `wealth:u:<uid>:txp` | txId only (rows are in `txr`; balance after is composed from `bal`) | `transaction`, `balance` | 6 h sliding |
| Account detail | hash `wealth:u:<uid>:det` | accountId → last 30 balances, this month in and out, splits (compressed) | `account`, `balance`, `split` for that id | 1 h per field |
| Module lists (interest, bills, rewards, offers, people, jobs) | hash `wealth:u:<uid>:<module>` | view name → compressed rows | that module's kind | 6 h sliding |
| Request status | hash `wealth:req:<requestId>` | state, error code, saved ids | each step | 1 h |
| Done events | hash `wealth:evt:<yyyyMMddHH>` | eventId → 1 | the consumer | 25 h |
| User context (exists) | `wealth:nexus-requestContext:<uid>` | | role or menu change | 300 s |

**Composed on read, never stored:** the accounts overview (banks → accounts with balance, from `acc`, `bal` and the subtypes), the Overview, the
account-detail header, the pending-review rows with their balance after Accept. A change to an account or balance therefore updates **every** screen
that shows it, with one write and no stale copy.

Only `wealth:*` keys are written or deleted, never a flush (the Redis is shared with the games, design D-6). Every key has a TTL, so a missed event
can leave a value stale for at most that time, never forever.

**Not cached:** pages of a list beyond the capped 200 (they use the keyset index: [db-review.md](db-review.md) §6) and anything that must be exact
at read time (Accept's balance check, a recorded balance's duplicate test); those read the DB.

### Read path

1. `GET`-type API calls `WealthCacheService.get(key)`. Redis down or key missing counts as a miss.
2. Miss: take a short lock `wealth:lock:<key>` (single flight, 10 s) so ten simultaneous misses run one query; build from the DB; write the key with its
   TTL; return it. A caller that loses the race waits briefly and reads the new value.
3. The response is the same DTO either way, so the BFF and UI do not know whether it came from Redis.

## 4.1 Memory budget: the Redis has 30 MB today and never evicts

Owner decisions 2026-11-26: the VM is short of memory, so caching stays in Redis and not in the JVM; the existing Redis (30 MB) is used now and will
be made bigger later.
Read from the live server (`INFO`, no values read):

| Fact | Value |
|---|---|
| Plan size | 30 MB |
| In use now | 2.45 MB (peak 2.95 MB), 6 keys, all the games' (`growx`, `bfsave`) |
| Eviction policy | **`noeviction`**: when it is full, a write fails with an out-of-memory error; nothing is dropped to make room |
| Version, TLS | Redis 8.8.0, plain `redis://` (no TLS) |

So the cache must never be able to fill it, and a failed cache write must never break an API.

**The budget is a setting, not a limit in the code.** `wealth.cache.budget-mb` is **12** today (the games keep their share and there is headroom).
The owner is increasing the Redis later; when that happens, raising this one number is the only change. The two thresholds are percentages of it:
**80%** stops caching the cold data (detail, module lists), **95%** writes nothing new.

Expected size with one owner, with the design above (estimates, measured in step 1):

| Data | Rough size | How |
|---|---|---|
| Subtypes, roles | < 3 KB | reference data |
| Accounts and balances | about 3 KB | 15 accounts at about 150 + 60 bytes |
| Summary | < 1 KB | |
| Transactions (index and rows) | about 30 KB | 200 rows at about 120 bytes + index |
| Pending review | < 1 KB | ids only |
| Account detail | about 12 KB if every account is opened | 1 hour per field |
| Module lists | 3 to 10 KB each, compressed | |
| Request status, done events | about 100 bytes each, buckets | |

About **60 to 120 KB for one user**, against 300 to 600 KB if each screen kept its own copy. At that size 12 MB holds on the order of 100 users, and
the larger Redis the owner plans holds many more.

**Rules that keep it small**
1. **Every Wealth key has a TTL** and the cache service refuses to write one without it. No key lives forever.
2. **One copy of each fact** (the design above); screens are composed on read.
3. **Compress** any value above 4 KB with gzip before storing (JSON shrinks 5 to 10 times); the cache service does it and reads it back transparently.
4. **Cap what a list holds:** 200 transactions, 30 balance-history rows. Older rows are read from the DB.
5. **Do not cache** large or rarely read data: Stock Advisor reports and messages, AI data, upload files, snapshots (Records). They are read from the DB.
6. **Sliding TTL:** what is used stays, what is not used leaves by itself; cold per-account detail has its own 1 hour field expiry.
7. **Watch the size:** the BSS reads `INFO memory` every 5 minutes and compares it with the budget (thresholds above). Both are logged and shown in
   System status as a Redis memory line.
8. **A failed write is a miss:** an out-of-memory or connection error on a cache write is logged and ignored; the API still answers from the DB.
9. Only `wealth:*` keys are touched, never a flush; the games' keys are left alone.

**In the VM (memory is short there too)**
- **No in-process cache** (no Caffeine or map in the JVM): all caching is Redis, so the BSS heap stays small.
- **Kafka consumers inside the existing BSS, one thread** (`concurrency 1`), `max.poll.records` 10 and small fetch sizes, no second container.
- Cap the JVM heap (`-XX:MaxRAMPercentage`) so the container's 400 MB limit holds; measure the BSS memory after step 2 before adding more consumers.

**No TLS on this Redis.** Balances would cross the internet unencrypted, and the games can read every key. Two protections, both cheap: the cache holds
no email address, token or key, and the cache service can **encrypt each value with AES-256-GCM** (key from `WEALTH_CACHE_KEY`, never in the repo)
after compressing it. With that, what sits in Redis and travels to it is unreadable and tamper-evident without TLS. Recommended; see §9.

## 4.2 Which APIs use Redis: by how often they are called

Redis memory and the work of keeping it fresh go to the APIs that are called most. Rarely used APIs read the database, and APIs that only write
(login, logout and the like) never cache anything. The ranking comes from the old app's code, since the old app keeps no request counts:

| What the old app does | Called | So |
|---|---|---|
| `GET /api/auth` (who am I) | on every page load | hottest, already cached 300 s as the user context |
| `GET /api/dashboard` | on every page open, and again after each write (6 call sites) | hot |
| `GET /api/loans` (people list) | at start, **every 3 minutes** while the tab is visible, and every time the tab is shown again, only to draw the notification badge | the most frequent call of all |
| planned bills, ledger first page | with the dashboard on load | hot |
| Bank, Transactions, Investments, Interest, Rewards, Offers screens | when opened | warm |
| Roles, records, data quality, jobs, Stock Advisor, AI data, API usage, providers | admin only, rarely | cold |
| Agents (prices, balances, imports) | hourly and daily | writes, not reads |

### Five tiers

| Tier | Meaning | Redis use | APIs |
|---|---|---|---|
| **T1 Hot read** | every page load, or on a timer | Always served from Redis and kept **current by events** (the consumer updates the fields at once). Built ahead of the first request (warm-up below). | CUS-03, DSH-01, **DSH-02 (new)**, ACC-01, TXN-01, TXN-04, OBL-02, PPL-01 |
| **T2 Warm read** | when a screen is opened | Cache-aside: stored on the first read and expires by sliding TTL. An event **updates it only if it is already there**; nothing is built for a screen nobody opens. | ADM-01, ACC-02, ACC-03, ACC-07, INV-01, INT-01, OBL-01, RWD-01, RWD-05, RWD-09, UPL-01 |
| **T3 Cold read** | admin or rare | **No Redis.** Read the database directly (indexed, per [db-review.md](db-review.md)). | ADM-03, TXN-08, INV-05, UPL-06, QLT-01, QLT-05, JOB-01, ADV-01, ADV-03, ADV-07, ADV-08, ADV-11, ADV-15 to ADV-17, ADV-19, ADV-22 |
| **T4 Write** | changes data | **Never cached.** After the DB commit it publishes an event; the consumer updates the T1 fields and the T2 fields that exist. | every other API in [api-list.md](api-list.md) that is not T1 to T3 or T5 |
| **T5 Identity and public** | login, logout, register, reset, sign out everywhere, health, public lend page | **No caching at all.** Nothing is stored for them. (The login rate limit and the user-context eviction on logout already use Redis counters; that stays as it is and adds nothing.) | CUS-01, CUS-02, CUS-04, CUS-05, CUS-06, SYS-01, SYS-02, PPL-16, PPL-17 |

The memory budget goes mostly to T1 (accounts, balances, summary, the transaction index), a little to T2, and none to T3, T4 and T5.

### Two changes the usage ranking asks for

1. **A badge API (DSH-02, `dashboard/badges`).** The old app loads the whole people list every 3 minutes only to show a number. DSH-02 returns just the
   counts (open "I've paid" requests, bills due, items to review) straight from the `sum` hash: a few bytes, no database, no screen data. The people
   list (PPL-01) is then read only when the People screen is opened.
2. **Warm-up on sign-in.** A successful login (which itself caches nothing) publishes a `warm` event; the consumer builds the T1 models for that user
   in the background, so the first screens already find them in Redis and the database does not take the burst of cold reads.

### Keeping the ranking honest: count the calls

The old ranking is an estimate. The new stack measures it: every read API adds one to `wealth:stat:<yyyyMMdd>` (a hash, field `<apiId>:hit` or
`<apiId>:miss`, expires after 8 days, a few hundred bytes). A nightly report logs the calls per API and the hit rate. The tier of each API is one
line of configuration (`wealth.cache.policy.<apiId>=hot|warm|none`), so after a month of real use an API is promoted or demoted without code changes.
An API with many calls and a low hit rate is a sign its event update is missing; one with few calls and a large cached value is a candidate for T3.

## 5. No counting on every read

The old app counts and sums on each request: `count(*)` for an account's transaction total, grouped counts of the job queue, user counts per role,
and the Overview's sums over accounts, balances and transactions. In the new stack these are **maintained**, not computed per request:

| Figure | Where it lives | Updated by |
|---|---|---|
| Net worth, totals per bank and per category (CASA, investment, liability) | `wealth:u:<uid>:sum` fields `casa`, `investment`, `liability`, `netWorth` | recomputed by the consumer on `account` and `balance` |
| Transaction count (total, pending, this month in and out) | summary fields `txTotal`, `txPending`, `monthIn`, `monthOut` | recomputed on `transaction` |
| Open bills, bills due soon, subscriptions | summary fields `billsDue`, `billsOpen`, `subscriptions` | recomputed on `bill` |
| Open "I've paid" requests, people with a balance | summary fields `lendRequests`, `peopleOwing` | recomputed on `people` |
| Users per role | `wealth:ref:role-counts` | recomputed on role or user change |
| Job queue counts | `wealth:jobs:queue` | updated by the worker when it takes or finishes an item |

**Recompute, not add and subtract.** On a change, the consumer runs one grouped query for that user and writes the whole summary. A running `+1`/`-1`
drifts when a message is lost, duplicated or applied twice; a recompute is always right and costs one small indexed query per change, not one per read.
Money in the summary is stored as decimal text, never as a floating-point counter (`HINCRBYFLOAT` would round). Plain `INCR` is used only where drift
does not matter (rate limits, which already work this way).

**Drift check:** a nightly job (the same scheduler as the interest job) recomputes every user's summary from the DB, compares it with Redis, and logs
and fixes any difference. A difference is a bug report, not normal.

## 6. Failure handling

| Failure | What happens |
|---|---|
| Kafka down, path A | The DB write has already committed. The event is not sent, so the service **deletes that user's affected keys directly** and the next read rebuilds them. No data is lost. |
| Kafka down, path B | The service falls back to the **synchronous** write (the same service method). The caller waits a little longer and the answer is `200` with the saved row, not `202`. |
| Redis down | Reads go to the DB (slower, correct). Writes still commit. Events keep being consumed; cache writes retry, then give up and the TTL covers the gap. |
| Consumer crashes mid-message | The offset was not committed, the message is delivered again, the idempotency key and DB natural key stop a double write. |
| Message fails every retry | It lands in `<topic>.dlt`, the request status is `failed`, and an admin screen row ("failed background saves") shows it with its error code. Nothing is dropped silently. |
| Event lost between commit and publish | There is no outbox table (the schema is frozen until the cut-over, D-1), so this window exists. The safety TTL and the nightly drift check cover it. After the cut-over an outbox table closes it fully. |
| Two writes for one user at once | Same key means same partition, so they run one after the other. |

## 7. Security and data rules

- Kafka uses `SASL_SSL` with SCRAM (already configured); credentials come only from `KAFKA_*` environment variables and are never logged.
- **Redis holds money data.** The Redis is the existing 30 MB one, with no TLS, shared with the games and set to never evict (§4.1; design D3, risk 8).
  The owner chose to use it. The protections are the size budget and, recommended, AES-GCM on every cached value (§4.1, §9). A bigger Redis with TLS
  stays the cleaner answer if the app grows.
- Events and cached JSON follow the same masking as the API: no token, no key, no full email in a log line or a payload.
- Cached JSON is per user and the key contains the user id taken from the token; a read never builds a key from request input.
- The cache is never the source of truth; a wrong cache is fixed by deleting the key.

## 8. What gets built, in order

New classes follow the existing layers. A new package is needed for the Kafka and cache code; the project rule is to ask first, so **`messaging`
(producer, consumers, envelope) and `cache` (read-model service) are proposed and need the owner's OK**. Everything else uses the existing packages.

| Step | Work | Done when |
|---|---|---|
| 0 | The `KAFKA_*` settings on the VM; topics created (the app does not create topics in prod); the Redis in use confirmed (30 MB, `noeviction`) | `KafkaConnectionTest` and a Redis ping pass from the BSS |
| 1 | `WealthCacheService` (get, put with mandatory TTL, gzip above 4 KB, optional AES-GCM, known-key invalidation, composed reads, sliding TTL, single-flight lock, memory watch against `wealth.cache.budget-mb`) with key and TTL constants; no Kafka yet | accounts list served from Redis, rebuilt on a miss, falls back when Redis is down or full; real sizes measured against §4.1 |
| 2 | Envelope, `kafka.enabled` switch, producer, `evt-changed` consumer that rebuilds the accounts models; path A for the accounts writes | a balance write refreshes the overview within a second; Kafka off still works |
| 3 | Summary hash and its recompute query; the Overview and the counts use it | no `count(*)` or `sum` in a GET path; drift job reports 0 differences |
| 4 | Path B commands (accounts, prices, imports, uploads), request status API, retries, DLT, "failed saves" admin row | redelivery test applies once; a poison message reaches the DLT |
| 5 | The same pattern, module by module, as each module is built (plan order) | each module's section in [api-list.md](api-list.md) gets its mode |

**Tests for every consumer:** redelivery applies the effect once; a business-rule failure goes to the DLT without retries; Kafka off runs
synchronously; Redis down still answers from the DB; a miss under 10 parallel reads runs one query.

## 9. Open questions for the owner

1. **Redis:** decided to use the existing 30 MB one. Do you also want every cached value encrypted (AES-256-GCM, key `WEALTH_CACHE_KEY`), since it
   has no TLS and the games share it? Recommended.
2. **Kafka:** which provider, and its limits (topics, partitions, retention, connections)? The plan uses 6 topics plus 6 dead-letter topics (12 in all) with 3
   partitions each. Can the app create topics, or does the owner create them?
3. **Background saves** for agent and bulk writes only (path B), with the owner's button presses saved at once (path A). Is that the intent, or should
   some owner actions also be queued?
4. **New packages** `messaging` and `cache` in the BSS: approved?
5. **`@KafkaListener`** (Spring) instead of GrowX's manual poll loop: approved?
6. **Event loss window** (no outbox table until the cut-over): acceptable with the safety TTL and the nightly drift check?
7. **VM memory:** decided to keep consumers inside the BSS (one thread), cache only in Redis, and cap the heap (§4.1). Measure the BSS memory after
   step 2 and raise the container limit only if it is needed.
