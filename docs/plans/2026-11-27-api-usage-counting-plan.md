# API usage: internal and external, counted in Redis and saved once

- **Date:** 2026-11-27
- **Status:** draft for the owner's review. **No code is written until the decisions in section 10 are answered.**
- **Owner request (2026-11-27):** "add API usage, internal and external, count it correctly, use Redis to consolidate and save the count."
- **Builds on:** [docs/migration/kafka-redis.md](../migration/kafka-redis.md) (section 4.2, "Keeping the ranking honest: count the calls": a Redis hash per day,
  fields `<apiId>:hit` and `:miss`, 8-day expiry), the old external usage screen (`api/_routes/api-usage.js`, ADV-16 `advisor/api-usage/list` in
  [api-list.md](../migration/api-list.md)) and the [nexus cache plan](2026-11-27-nexus-cache-refresh-via-kafka-plan.md) (Redis only through the nexus).

## 1. Words used here

| Word | Meaning |
|---|---|
| **Internal usage** | a call to one of **our own** APIs, counted where it is served (the BSS). |
| **External usage** | a call **we make** to someone else's API: Angel One today, and later Gemini, Anthropic, Yahoo and the others in Connections. |
| **Count** | one request or one outgoing call, counted **once**, when it has finished, with its result (ok or failed) and how long it took. |

## 2. What exists today (verified 2026-11-27)

- The shared interceptor in `wealth-common` already sees every request at its end: method, path, HTTP status and duration, and logs them (`API END -> ...`). It
  does not count.
- Outgoing calls are made in two places only: `AngelOneClient` (sign-in and holdings) and `ConnectionTester` (Test connection for the other providers).
  Redis, Kafka and Postgres probes are checks of our own infrastructure, not third-party APIs (D3).
- The table **`wealth_api_audit`** exists in the live database (empty): one row per external call with the shape of the answer. It is an **audit**, not a
  counter, and storing every call there would grow without limit. This plan keeps it for the "last answer" detail and adds a small counter table.
- The old app showed external calls per provider and day with the provider's published limits (`provider-directory.js`). The new screen keeps that idea.

## 3. What is counted, and what is not

**Counted (internal), at the BSS, once per finished request:**
- the **API name**, not the raw address: the route template Spring matched (for example `POST /wealth-service/api/v1/accounts/detail`), so ids never create
  new names. A request that matched no route is counted under one name `UNMATCHED`, so a scanner cannot create thousands of names.
- the result class: **2xx**, **4xx**, **5xx** (and `401`/`403` shown inside 4xx on the screen), and the time in milliseconds.

**Not counted:** browser pre-flight `OPTIONS` requests; `/actuator/**` and the health route (they would drown the real numbers; shown as one "probes" line if
wanted, D4); the usage screen's own reads (D5).

**Counted (external), at the one place each call is made:** provider (`angel-one`, `gemini`, ...), endpoint name (`login`, `holdings`, `test`, not the full
address), ok or failed, milliseconds. A failed call that is retried is counted as two calls, because the provider saw two.

**Never stored:** user ids, emails, tokens, request or response bodies. Only names, counts and milliseconds.

## 4. How a count is made, and why it is correct

1. **When:** after the response is complete (the interceptor's `afterCompletion`), so the status and time are known. One count per request: an asynchronous
   redispatch or an error forward does not count twice.
2. **Where:** a new `ApiUsageService` in the BSS nexus. `wealth-common` gets a small hook (an optional recorder the interceptor calls); the BSS supplies the
   recorder. The BFF is **not** counted in step 1: it has no Redis, and Redis is reached only through the nexus (D6).
3. **Never in the way of the request:** the call is made after the response is written and any failure is swallowed (logged once per minute). A Redis outage
   or the Redis switch set to **Inactive** never slows or breaks an API; counts for that time are lost and the screen says so.
4. **Atomic in Redis:** `HINCRBY`, never read-then-write, so two requests at the same moment both count. One pipelined call adds all the fields of one request.
5. **Batched in the BSS (optional, D8):** each BSS keeps counts in memory and adds them to Redis every few seconds in one batch. This turns thousands of tiny
   Redis calls into a few, and is still correct because the additions are sums.
6. **Day in IST** (the old screen's "today, IST"): the day key is the Indian date, so a day on the screen is a day for the owner.

## 5. Redis layout

One hash per day and kind, written only through the nexus:

```
wealth:usage:<yyyyMMdd>:internal    field  "<API name>|calls"   -> total
                                    field  "<API name>|2xx" / "|4xx" / "|5xx"
                                    field  "<API name>|ms"      -> sum of milliseconds (average = ms / calls)
wealth:usage:<yyyyMMdd>:external    field  "<provider>|<endpoint>|calls" / "|ok" / "|failed" / "|ms"
```

- Expires after 8 days (as in the design note), so a missed save does not lose data at once.
- Size: about 40 APIs times 5 fields times 8 days times 2 kinds is **well under 100 KB**. No effect on the 64 MB Redis cap.
- "Slowest call" and percentiles are **not** kept (they need more than sums); the average and the count are exact. D9.

## 6. Consolidated save to the database (the part that must not double count or lose counts)

A new small table **`wealth_api_usage`**: `day` (date), `kind` (`internal` or `external`), `name` (the API or `provider|endpoint`), `calls`, `ok_or_2xx`,
`client_4xx`, `server_5xx` or `failed`, `total_ms`, plus the GrowX audit columns; primary key `(day, kind, name)`. **A migration, so it needs the owner's approval
and a snapshot first** (D1).

**The save job** (runs every 5 minutes, and once more shortly after midnight IST for the day just ended):
1. **Move, do not copy:** `RENAME wealth:usage:<day>:<kind>` to `wealth:usage:flush:<day>:<kind>:<time>` (atomic). New counts start a fresh hash at once, so
   nothing counted during the save is lost or counted twice.
2. **Add to the table:** in **one transaction**, `INSERT ... ON CONFLICT (day, kind, name) DO UPDATE SET calls = wealth_api_usage.calls + excluded.calls ...`
   for every field of the moved hash, and a row in the batch ledger with the moved key's name (unique). If that name is already there the batch was already
   saved, so it is skipped: **a crash between the save and the cleanup cannot count twice.**
3. **Then delete** the moved hash.
4. **On any failure** the moved hash stays, and the next run saves it first. Nothing is lost while Redis keeps the key.
5. **If Redis restarts empty** (the private Redis does not write to disk, by design): at most the counts since the last save (5 minutes) are lost. The screen
   shows the time of the last save. D10 compares a 1-minute save and a Redis that keeps data on disk.

## 7. The screen and API

- **Screen:** admin, "API usage" (Tools). Today (live from Redis plus what is already saved), then the last 7 and 30 days from the table.
  - **Internal:** per API: calls, 2xx, 4xx, 5xx, average ms, share of all calls; sorted by calls. The nexus-cache plan uses this to confirm which APIs are hot.
  - **External:** per provider and endpoint: calls, ok, failed, average ms, last answer (from `wealth_api_audit`) and, where a provider publishes a limit, calls
    used against it (the old rule kept: no limit is shown unless the provider publishes it).
- **API:** `POST /wealth/api/v1/advisor/api-usage/list` (the name already reserved in the API list as ADV-16), admin only, decided in the BSS. Request: the number
  of days. Response: the two lists and `savedAt`.
- No per-user numbers (privacy), so no "who called".

## 8. Tests

- Internal: a finished request adds exactly one count with the right status class and time; a path id does not create a new name; `OPTIONS`, health and the
  usage screen are skipped; an unknown path counts as `UNMATCHED`; a Redis failure never fails the request.
- External: one count per call, ok and failed counted separately, a retry counted twice.
- Save: the rename moves counts made meanwhile to a fresh hash; a repeated save of the same moved key adds nothing; a failed database write keeps the moved
  key and the next run saves it; the midnight run closes the right day.
- A local run against the real Redis, then a check that the table numbers equal the number of calls made by a test script.

## 9. Steps and approval gates

| # | Step | Approval |
|---|---|---|
| 1 | Plan reviewed, decisions D1 to D10 answered | owner |
| 2 | Migration draft for `wealth_api_usage` and the batch ledger reviewed; snapshot, then applied | **yes** (database change) |
| 3 | `wealth-common` hook, BSS nexus service, the external recorder, the save job, the list API; BFF route; UI screen, all with tests, locally | no |
| 4 | Local run, numbers compared with a counted test script | no |
| 5 | Commit and push (common first); BSS then BFF then UI | **yes** |
| 6 | Raise the BSS container memory limit before deploying (the container is at 94 % at peak) | **yes** (server change) |

## 10. Decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| D1 | Add the new counter table `wealth_api_usage` (a migration), with a snapshot first? | Yes; `wealth_api_audit` stays for the last answer only |
| D2 | Count internal usage at the BSS only for now? | Yes |
| D3 | Treat Redis, Kafka and Postgres checks as **infrastructure**, not external API usage? | Yes (not counted) |
| D4 | Leave health and actuator out of the counts? | Yes |
| D5 | Leave the usage screen's own reads out? | Yes |
| D6 | Count the BFF too later, by sending its counts to a nexus route, not by giving the BFF Redis? | Later, as a second step |
| D7 | Day boundary in IST? | Yes |
| D8 | Batch the counts in memory and add them to Redis every few seconds? | Yes (fewer Redis calls, same totals) |
| D9 | Keep only counts and total time (exact average), no percentiles? | Yes |
| D10 | Save every 5 minutes with the Redis as it is, or every minute, or switch the Redis to keep data on disk? | Every 5 minutes now; decide on disk after a month of real numbers |

## 11. Update (owner, 2026-11-27 later): BFF and BSS apart, third parties, and jobs

"Internal is our APIs, split BFF and BSS; external is the third parties; a job may call a service, so count job usage too." Built as follows (this settles D6).

- **Four kinds** in Redis and in `wealth_api_usage.kind`: `bff` (our BFF routes), `bss` (our BSS routes), `external` (third-party calls) and `job` (scheduled jobs). The
  earlier `internal` becomes `bss`; migration `0062_api_usage_kinds.sql` changes the allowed values of the column (the table is empty today).
- **BFF counts** are taken by the same interceptor hook in the BFF (`ApiUsageSender`), held in memory, and **reported to the BSS every 15 seconds** to
  `POST /wealth-service/api/v1/internal/usage/record` with the shared service key (`WEALTH_SERVICE_KEY`, no user token), at most 500 names per report; the BSS
  refuses the whole report if the key is wrong or any name or count is out of range, so a bad sender cannot fill the memory or the table. While the BSS cannot be
  reached the BFF keeps the counts (up to 2,000 names) and sends them later. Without the key the BFF counts nothing. The BSS does not count that route itself.
- **Jobs:** a scheduled job runs inside `IfApiUsageService.runJob(name, work)`. One run is one call under `job <name>`: worked or failed, and how long it took.
  The daily Angel One fetch is `broker-fetch` and counts as failed when any row failed. The save and drain tasks of this feature are housekeeping and are not counted.
- **A job's outside calls:** an outside call made on a job's thread is listed apart, for example `angel-one holdings (job broker-fetch)`, so the numbers
  of a user pressing Fetch now and of the daily job are never mixed.
- **Screen:** four lists: Internal BFF, Internal BSS, External, Jobs.
- **Needs before it is live:** the migration `0062`, and `WEALTH_SERVICE_KEY` set on **both** the BFF and the BSS (the BSS container has no such setting today; without it
  the BFF list stays empty and the BSS refuses the reports).
