# Environment settings and menus: two tables, no hardcoded copy

Two small tables hold what used to be written in code. Both were added by additive migrations (one new table each) and applied to the new Neon database on 2026-11-26. Migration 0054 (audit columns) is still not applied; both tables attach its trigger themselves when it runs.

## `wealth_settings` (migration 0055)

One row per setting, key in (`ui_to_bff`, `bff_to_bss`, `redis`, `kafka`, plus `signup_code` from 0077, `job_broker_fetch` from 0083, `job_gmail_fetch` from 0084 and `job_evidence` from 0085). Postgres is not here: the BSS needs it to read the table.

| Column | Meaning |
|---|---|
| `setting_key` | primary key |
| `setting_value` | the address: `http://host:port` for the two service addresses, `host:port` for Redis, a comma list for Kafka (a single space = not set) |
| `username` | the user to sign in as; empty = the deployed one |
| `password_enc` | AES-GCM, base64(iv + ciphertext), key `WEALTH_CONFIG_KEY`; empty = the deployed password |
| `crtd_dt`, `crtd_by`, `updt_dt`, `updt_by` | GrowX audit columns, system user 1 |

**The table is the source of truth. At boot each application picks its setting from it and holds it in memory; a missing row is created from the deployed setting.**

| Setting | Who reads it at boot | How |
|---|---|---|
| `redis`, `kafka` | BSS | straight from the table (`EnvironmentSettings.pickAtBoot`) |
| `bff_to_bss` | BFF | asks the BSS at the deployed address, `POST /internal/settings/pick`, header `X-Service-Key`; used only if it answers |
| `ui_to_bff` | UI (Next.js server) | asks the BFF, which forwards to the BSS; used only if the BFF and BSS behind it answer |

Every change an admin makes (Settings > Environment) is checked first (it must answer), saved to the table, then used. **Reset to default** writes the deployed value back. If the table cannot be read, the deployed settings stay in use.

Server settings (never in the table or a screen): `WEALTH_CONFIG_KEY` (BSS; base64 of 16, 24 or 32 bytes; without it a password cannot be saved) and `WEALTH_SERVICE_KEY` (the same value on the BSS, BFF and UI; without it the BFF and UI keep their deployed address at boot).

## `wealth_menus` (migration 0056)

The navigation and the permission list. Columns: `menu_key` (pk), `parent_key` (submenu of), `label`, `route`, `menu_group` (Money, Activity, Tools), `sort_order`, `admin_only`, `active`, audit columns.

- **Sidebar and tabs:** the BSS builds the signed-in user's tree (`POST /menus/list`): active entries only; the admin sees all, anyone else sees entries that are not `admin_only` and are in their role's list (a role with nothing saved sees all); a submenu shows only with its menu.
- **Permission screen:** lists every entry that is not `admin_only`, each menu followed by its submenus. A submenu cannot be given without its menu (error 6016). `active = false` hides an entry from the sidebar while its page is not built; it still shows on the permission screen.
- **Permissions** stay in `wealth_role_menus.menus` (a list of `menu_key`); a submenu is allowed by its own key.
- To add, rename, reorder, hide or move an entry: change the row. Page components stay in code.

## `wealth_roles` (migration 0057)

`role` (pk, 2 to 30 of a-z 0-9 dash), `label`, `locked`, audit columns. Seeded with `admin` (locked: always sees every menu, cannot be changed) and `user`. `wealth_users.role` and `wealth_role_menus.role` now link to it instead of fixed checks ('user'/'admin' and 'user').

- **Add role** (Settings > Menus by role): from a name; the key is made from it; it starts with Overview only (least privilege); its menus are ticked in the same table.
- **Users** (Settings > Users, a row in `wealth_menus`): every user with a role selector. A role change bumps `session_version` (the user is signed out). Refused: your own role (6019), the last admin (6018), a role that does not exist (6006).
- Permission screen lists every menu entry; admin-only ones are shown, marked and locked.

## `wealth_connections` (migration 0058)

Third-party services (Settings > Connections): `provider` (pk), `label`, `base_url`, `credential_enc` (AES-GCM, `WEALTH_CONFIG_KEY`), `key_hint` (last 4 characters), `enabled`, `priority`, `last_status` (ok or failed) and `last_checked_at`. Seeded, all off: gemini, anthropic, angel-one, yahoo. Add provider and Remove are available for any other service.

- **Test connection** (BSS, one request, 8 s): Gemini `GET /v1beta/models?key=`, Anthropic `GET /v1/models` with `x-api-key`, Yahoo a public chart request: each must answer 2xx. Angel One and any other provider only have to answer (bearer key if set). Redirects are not followed; the key is never logged or returned.
- Any change to a row clears its last test result. The key is never read back: the screen shows only whether one is saved and its last four characters.
- Nothing yet *uses* these rows: the modules that call Gemini, Angel One and Yahoo will read the enabled rows by priority.

## Angel One holdings fetch (migration 0059)

Columns added to `wealth_connections`: `credential_extra_enc` (the client code, PIN, TOTP secret and MAC address as one AES-GCM block), `owner_user_id` (the user whose demat account is written; the admin who saved the row), `auto_fetch`, `last_fetch_at`, `last_fetch_note` (up to 200 characters).

- **Fetch now** (Settings > Connections > Angel One, admin only, `POST admin/connections/fetch`): signs in with the saved login (a TOTP code is made from the secret), reads `getAllHolding`, and writes it in one transaction. **Test connection** does a real sign-in when the login is complete.
- **Timed fetch (replaces the daily 18:30 fetch, 2026-11-30):** the BFF calls the BSS once a minute (`POST /internal/broker/sync-due`, shared service key). The BSS fetches a user with auto-fetch on only on weekdays 09:15 to 15:30 IST, when that user's own interval has passed, and not when the job is switched off or the user is paused for a holiday. It writes as `cron` (system user 1 in the audit columns). A failure is noted on the user's connection and the next try waits for the next interval. The cash balance row is written only when the cash changed.
- **Several Gmail mailboxes (2026-11-30, migration 0086):** a user can connect up to five mailboxes. The first stays the provider `gmail-user`; the others are `gmail-user-2` to `gmail-user-5`, one `wealth_user_connections` row each with its own token and address (the migration adds the four provider rows to `wealth_connections`, scope `user`). The first row also holds the user-level data: statement passwords, the timed read switch and interval, what the last read found, and where a read is. Connect: `gmail/connect-url` takes a `slot` (the OAuth state carries user, expiry and slot); a slot above 1 needs the first connected, and the same address is never connected twice. Reads (`gmail/fetch` alerts, `gmail/statements`, so also the Data quality buttons and the timed read) go through every connected mailbox; one that fails is marked failed on its own row and the others go on (all failing is the usual GMAIL_FETCH_FAILED). A mail kept with a statement is `id` for the first mailbox and `slot:id` for the others (also the alert reference `gmail:<slot>:<id>`), so a retry or a download uses the right token. `gmail/test-mailbox` and `gmail/disconnect-mailbox` act on one mailbox ({slot}, the first when left out); disconnecting the first one while others are connected keeps its row on, without its token, for the passwords and settings. The status carries `mailboxes` (slot, masked address, last result) and `maxMailboxes`.
- **Gmail timed read (2026-11-30):** the BFF calls the BSS once a minute (`POST /internal/gmail/sync-due`, shared service key). For every user with Gmail connected and "Read my Gmail automatically" on (saved beside their token as `autoFetch` and `intervalMinutes`, `gmail/auto-save`), whose own interval has passed since their last read began (a manual read counts) and who has none in progress, the BSS starts the same background read as the Data quality buttons, kind `all` (bank alert mails and statements), on Kafka or a worker. All day, every day; no holiday guard. Settings (Settings > Environment > Jobs, row `job_gmail_fetch`, migration 0084, not applied yet): `enabled`, `defaultMinutes` (15), `minutes` (the intervals a user may pick, from 5, 15, 30, 60). Until 0084 is applied the BSS keeps the deployed defaults. How many mails and how far back a read looks stays in Connections > Common (`statementDays`, `statementMax`, `alertDays`).
- **Daily stock evidence job (2026-11-30):** the BFF calls the BSS once a minute (`POST /internal/evidence/run-due`, shared service key). On a weekday, once the admin's start time (default 17:00 IST, allowed 16:00 to 23:59) has passed and today's run is not taken (a lock named by the date, kept 20 hours, in Redis or in memory), the BSS runs in the background, in order and waiting for each step: the Angel One price history of every held share (as the admin who owns the Angel One connection row, with that admin's saved login), then the stock evidence collection (NSE statements, announcements, technical figures). One run a day; a step that cannot start (no login) does not stop the next. Settings (Settings > Environment > Jobs, row `job_evidence`, migration 0085, not applied yet): `enabled`, `runHour`, `runMinute`; the screen also shows how the last run ended (kept in memory). Until 0085 is applied the BSS keeps the deployed defaults. The advisor pack and gate stay per stock, read by the AI agent.
- **Job settings (Settings > Environment > Jobs, migration 0083):** the row `job_broker_fetch` of `wealth_settings` holds JSON: `enabled`, `defaultMinutes` (10), `minutes` (the intervals a user may pick, from 1, 5, 10, 15, 30, 60), `holidayRuns` (3, range 2 to 10) and `holidayMinutes` (30, range 10 to 120). Holiday guard: identical holdings in that many runs over that many minutes pause the user for the rest of the day. A user's own interval is saved beside their auto-fetch switch (`intervalMinutes`, 0 keeps the saved one); a saved interval an admin no longer allows falls back to the default. Admin routes `admin/environment/jobs/get|update|reset`; the settings are saved before they are used and kept after a restart. Until 0083 is applied the BSS keeps the deployed defaults.
- **Where it is written:** the owner's account `angel-one-demat` (bank "Angel One", subtype `demat_equity`, INR; created on the first fetch). Per share: `wealth_instruments` (asset class `indian_equity`, unit `share`; symbol without the `-EQ` suffix; new shares get price source `yahoo` and `SYMBOL.NS` or `.BO`; an existing instrument is never changed), `wealth_holdings` (quantity, invested value = quantity x average price, `active`), `wealth_instrument_prices` (the last traded price, source `angel-one`). Holdings no longer reported are set `closed` with quantity 0 (the row is kept).
- **Errors:** 6023 the login is incomplete; 6024 Angel One refused or could not be reached (its short reason is in the row's note, never a secret).
- The legacy position sync (migration 0006) also writes `wealth_holdings` from the old tables: a share held in both places is updated by whichever wrote last.

## Broker holding details (migration 0060) and the Investments page

Nullable columns for what Angel One reports besides quantity and price: `wealth_instruments.isin` and `exchange` (an existing instrument only has an empty one filled in, nothing else changes); `wealth_holdings.product`, `t1_quantity`, `collateral_quantity`, `haircut`, `broker_close` (previous close) and `broker_pnl` / `broker_pnl_percent` (Angel One's own profit or loss, may be negative). Quantities and the close cannot be negative (a negative value from the broker is left empty). They stay empty until the next fetch.

- **Investments** (menu row `investments`, `/investments`, switched on in `wealth_menus`): `POST investments/list` returns the caller's active holdings with account, instrument, latest price, value (quantity x price) and gain (value - invested, only when the account and share currency match), largest value first. Current value is the rupee value of every priced holding (foreign ones converted with the saved FX rate), the same as Banks and Overview; invested and gain cover only the rupee holdings that have an invested amount; a share with no price stays in the list and is counted as "without a price".
- Accounts valued by holdings (demat) now count at that market value on Overview and Banks, shown as an Estimate.

## Bank SMS sender names (migration 0081)

`wealth_bank_senders`: the SMS sender names shared by every phone with the Wealth SMS app. A row says "an SMS whose sender id contains `sender_name` is from a bank whose name contains `bank_name`" (both compared ignoring case). Columns: `bank_name` (2 to 60), `sender_name` (`^[A-Z0-9-]{2,20}$`), `status` approved / pending / rejected, `suggested_by`, `decided_by`, `decided_at`, audit columns; unique on `upper(bank_name) + sender_name`. Seeded with the common Indian bank ids (HDFCBK, ICICIB, SBIINB, AXISBK, KOTAKB, …).

- **Phone** (`POST sms-ingest/banks`, token in the body): the owner's active banks, each with `senders` (approved rows whose bank word is in the bank's name, plus the owner's own pending ones) and `pending` (the owner's own, marked in the app). The app reads SMS from every name in `senders`; nothing is typed on a phone unless the bank has no name yet.
- **Suggest** (`POST sms-ingest/suggest` {token, bank, sender}): a pending row for one of the owner's banks. 6082 the bank is not the owner's; 6081 a bad name or one that was rejected before. The owner uses it at once; everyone gets it once approved.
- **Admin** (Settings > SMS senders, menu row `settings-sms-senders`, admin only): `POST sms/senders/list` (pending first, with the suggester's email), `sms/senders/decide` {id, approve} (6083 when not pending), `sms/senders/add` {bank, sender} (approved at once; a pending twin is approved instead of duplicated). `sms/senders/update` {id, bank, sender} changes a row whatever its status (6081 when that pair already exists), `sms/senders/delete` {id} removes it (6083 when gone); phones drop a removed name on their next refresh.

## Phone status for bank SMS (migration 0082)

The Wealth SMS app sends a `status` object with every call (`sms-ingest/push`, `banks`, `suggest`): `appVersion`, `autoSending` (`on` = SMS access allowed and no battery limit, `limited` = the phone restricts the app in the background, `off` = SMS access not allowed), `syncMinutes` (the timed catch-up interval, 0 = off), `lastSeen` and `lastSync` (one line each, a sender id and a time, never the SMS text). The BSS keeps the last report on `wealth_sms_devices` (`app_version`, `auto_sending`, `sync_minutes`, `last_sms_seen`, `last_catch_up`, `status_at`) and returns it as `status` on each phone in `sms/device/list`. Connections > SMS shows it under each phone and in its badge (Working / May stop / Off). A call without a status changes nothing.

## Claude work (migration 0111, 2026-12-06)
Settings > Claude work, menu row `settings-claude-work` (admin only, sort 100). Read only: `POST claude-work/list` (BFF `/claude-work/list` to BSS `/claude-work/list`) returns the counts of the `wealth_job_queue` rows whose `handler_key` is `claude_agent` (waiting, running, stalled, done, failed, done in 24 h), the agents working now and the 100 newest items.
- An agent is a running item whose lock has not run out; its name is `payload.worker` (written by the worker when it takes the item). A running item whose `locked_until` has passed is stalled, not an agent. Agents working = distinct names.
- `payload.instruction` is the work, `payload.requested_by` who asked, `result.answer` the answer, `error` the failure. No table or column was added.
- Rows with this handler must carry a very large `min_budget_ms` (2000000000): the app's own worker (`claimNext`, `api/_lib/job-queue.js`) takes any pending row whose budget fits, whatever its handler, so this keeps it from taking Claude work.
