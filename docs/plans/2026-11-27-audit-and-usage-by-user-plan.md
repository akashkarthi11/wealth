# Who made the change, and API usage by user (plan, draft)

Owner request, 2026-11-27: "i need who made, then in api usage i can see me and all, choose users filter".
Status: **approved by the owner 2026-11-27 and built locally** (migrations 0063 and 0064 applied to Neon after a snapshot of the audit and usage tables; code and tests done; nothing pushed).
Change from the draft: `user_id` is the user's **uuid** (`wealth_users.id`), not an integer, because migration 0054 (which adds the integer `user_no`) is deliberately not applied on Neon.

## 1. What is wrong today (checked read-only on the database, 2026-11-27)

- `wealth_audit_log` has 56 rows and 24 triggers. Every row has `actor = 'external'`, including the app's own holdings saves, so nobody is recorded.
- The table has only `actor` (owner / agent / cron / external). It has no user column, although every write already sets `wealth.user_id` for `crtd_by` / `updt_by`.
- `wealth_api_usage` counts per day, kind and name only. It has no user, so the screen can show "all" and nothing else.

## 2. Audit: who made it

- **Migration 0063 (additive):** `wealth_audit_log.user_id uuid NULL` (the user's id; NULL for cron and jobs). The trigger function `wealth_trg_audit()` stores
  `NULLIF(current_setting('wealth.user_id', true), '')::uuid`; an unreadable value is stored as NULL. Existing rows stay as they are (user NULL = before this change).
- **Code:** first find why `actor` arrives as `external` (an unreached `setActor`, or only old code ran). If `setActor` is not reaching the trigger, fix it in
  `WealthBaseDaoImple` (the one place); every write DaoImple already calls it. Test: a write through the DaoImple on PGlite leaves an audit row with the actor and user.
- Which tables have an audit trigger stays as it is. Tables without one (settings, connections, users, menus) are a separate decision.

## 3. API usage by user

- **Migration 0064 (additive):** `wealth_api_usage.user_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'` (all zeros = no user: jobs, login, outside calls made by the system) and the primary key becomes
  `(day, kind, name, user_id)`. Existing rows keep the all-zero id. The batch ledger table is unchanged.
- **Counting:** the BSS interceptor already runs on every request with the caller known (`RequestHeaderUtil.getUserId()`); the count key gets the user. The BFF report gets a user per
  count. Redis field names become `name|user|field` (user `-` = none; the older `name|field` still reads as no user, so a deploy loses nothing). Jobs and outside calls made by a job count under no user. Memory buffer cap `USAGE_BUFFER_MAX` stays; the per-user key grows
  the number of keys, so the cap is checked again with the real user count.
- **API:** `ApiUsageRequestDto.userId` (optional text): empty = all users; `me` = the caller; or a user id. A new field `users` in the answer lists who has any usage in the period
  (user id, email, calls, me) so the screen can fill the choice. Admin only, as today. No bodies or values are stored.
- **Screen:** a "User" choice next to the period chips: All users (default), Me, then each user with usage. The totals, tabs and rows use the chosen user.
  Outside calls and jobs have no user and show only under All users (a note says so).
- **Privacy:** only the user id and email are shown, to admins. No request data is stored.

## 4. Order of work after approval

1. Owner approves migrations 0063 and 0064 and a snapshot of `wealth_audit_log` / `wealth_api_usage` is taken.
2. Apply both with the one-off runner, record them in the ledger, run the PGlite tests.
3. Code: audit actor fix, usage per user (common DTOs, BSS, BFF sender, UI). Tests for each, including Redis off and the user filter.
4. Nothing pushed until "push".

## 5. Open points

- The other session owns the API usage code and has uncommitted edits in the same files; this change builds on its current files and is coordinated with it.
- The refresh-time migration draft in the nexus plan moves from 0062 to 0065 (0062 is taken by the usage kinds).
- Until this code is deployed, the older BSS on the server cannot save usage counts (its upsert names the old key); it keeps them in memory and retries. 0061 and 0062 are not in the migration ledger on Neon although the table exists; the runner will see them as pending and they are safe to run again.
- The audit `actor` was `external` on every row because those batches ran before the actor was set; PGlite tests now prove a write with `wealth.actor` and `wealth.user_id` set is recorded with both. A live check after the next fetch is still open.
