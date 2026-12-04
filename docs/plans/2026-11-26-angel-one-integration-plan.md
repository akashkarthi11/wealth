# Angel One integration (read-only view) in the Spring Boot stack

- **Date:** 2026-11-26
- **Status:** draft v3 for the owner's review (v2: credentials live in the **Third-party Connections** screen, not in GitHub secrets; v3: the admin switches
  each service between a **shared key for all** and a **per-user key** that each user sets in the Connections menu, section 3.4). **No code is written until the decisions in section 9 are answered.**
- **Builds on:** [module migration plan, section 10 (Module 6 - investments, Angel One)](2026-11-26-module-migration-plan.md) and the old route
  `api/_routes/angel.js` (documented in [modules/integrations](../modules/integrations/README.md)).
- **Owner request (2026-11-26):** "angel one integration ... make plan first".

## 1. Goal and scope

**In scope (this plan):** a **read-only** view of the signed-in user's **own** Angel One account in the new stack: holdings, funds (RMS) and positions,
plus a connection state ("connected" or "setup required: missing X"). The old app showed only the owner's account to the admin (`GET /api/angel`); v3 of this
plan makes the key **per user, with a shared admin key as an option** (section 3.4).

**Out of scope:** order calls of any kind, writing holdings or prices into the database, scheduled sync, the broker ledger import, tokens kept between
requests. A scheduled sync into `wealth_holdings` / prices is a separate plan (open decision D1).

## 2. What is verified

Verified on **2026-11-26 from the BSS VM** (`140.245.200.17`, the address registered in SmartAPI), with one login attempt and no data printed or stored:

| Step | Result |
|---|---|
| TOTP generated from the secret (HMAC-SHA1, 30 s, 6 digits) | accepted |
| `POST /rest/auth/angelbroking/user/v1/loginByPassword` | HTTP 200, `SUCCESS`, token returned |
| `GET /rest/secure/angelbroking/portfolio/v1/getAllHolding` | HTTP 200, `SUCCESS`, 17 holdings |
| `GET /rest/secure/angelbroking/user/v1/getRMS` | HTTP 200, `SUCCESS`, 14 fields |
| `GET /rest/secure/angelbroking/order/v1/getPosition` | HTTP 200, `SUCCESS`, no open positions |

- The BSS VM's outbound address is `140.245.200.17` (IPv4 only); `apiconnect.angelone.in:443` opens in about 24 ms.
- The test sent the headers `X-PrivateKey`, `X-MACAddress`, `X-UserType: USER`, `X-SourceID: WEB` and also `X-ClientLocalIP` / `X-ClientPublicIP`.
  Whether the last two are required was **not** tested (an extra login is another attempt on the account).
- Server 65 (the BFF) goes out as `140.245.251.65`, which is **not** registered. Only the BSS may call Angel One.
- **Angel One is already a third-party service.** Migration 0058 seeds the row `angel-one` ("Angel One (broker)", `https://apiconnect.angelone.in`, off,
  priority 1) in `wealth_connections`, and it exists in the live database with **no key saved**. The Connections screen (Settings > Connections, admin only)
  already has list / save / test / remove routes (`/wealth-service/api/v1/admin/connections/...`). Its table stores **one** encrypted credential per
  provider (AES-GCM, BSS setting `WEALTH_CONFIG_KEY`, up to 500 characters) plus the last 4 characters as a hint.
- `ConnectionTester` already notes that Angel One "needs more than a key" and today only checks that the address answers.
- Not yet true on the live servers: the deployed BSS image is older than this code, and its container has **no `WEALTH_CONFIG_KEY`**, so a key cannot be
  saved there yet.

## 3. Design

The chain stays `UI -> BFF -> BSS`. Only the BSS talks to Angel One.

| Layer | Work |
|---|---|
| **BSS** | `IfAngelServiceContract`, `AngelServiceController`, `IfAngelService`, `AngelServiceImple`. Reads the `angel-one` row with the existing `IfWealthConnectionDao` and decrypts it with the existing `SettingsCipher`; uses the row's `baseUrl` and `enabled` switch. A Feign client for Angel One. Uses the signed-in user's id from `requestContextService` (an admin check only for the shared-key admin routes). A TOTP generator with `javax.crypto.Mac` (no new library). `ConnectionTester` gets an Angel One case (see D9). **No new table and no new SQL** (the row and queries already exist). |
| **BFF** | `IfAngelContract`, `AngelController`, `AngelValidator`, one method on `WealthFeignClient`. Pass-through only. |
| **wealth-common** | `AngelViewDto` and any new error code (build common first, push it first; see rules.md section 9). |
| **UI** | Admin-only "Angel One" page (Tools menu): connection state, missing settings, holdings, funds, positions, Refresh. Uses the existing `/api/bff/<module>/<action>` forwarder. |

### 3.1 Routes (proposed)

| Layer | Route | Notes |
|---|---|---|
| BFF | `POST /wealth/api/v1/angel/view` | header `Authorization`; no body; `ApiResponse<AngelViewDto, Void>` |
| BSS | `POST /wealth-service/api/v1/angel/view` | same; any signed-in user, **their own** account (the user id comes from the token) |

### 3.2 Response (`AngelViewDto`, proposed)

`connected` (boolean), `provider` ("Angel One SmartAPI"), `mode` ("read-only"), `fetchedAt` (ISO time), `setupRequired` (boolean), `missing` (list of setting
names), and `holdings`, `rms`, `positions` as Angel One returned them (pass-through, as the old app did). Missing settings return **HTTP 200** with
`setupRequired: true`, not an error, as before.

### 3.3 Flow in the BSS service

1. Take the user id from the signed-in token (never from the request). Not signed in: the existing error. (If D14 is answered "admin only", this is
   `requireAdmin()` instead.)
2. Load the `angel-one` row. If it is off, has no credential, or one of the five values is empty: return `setupRequired` with the `missing` names. No call
   to Angel One.
3. Login once (`loginByPassword`, client code, PIN, fresh TOTP). No token is stored; no retry loop.
4. With the token, the three GET calls (sequential is fine; parallel only if latency needs it).
5. Return the view. Any Angel One failure is mapped to one error code with a short message that never contains the PIN, TOTP, token or key.

### 3.4 Keys per user and shared keys (owner request, 2026-11-26)

"In Connections, set the API key per user, and the admin (all) too." Two owners for a key:

| Owner | Meaning | Who sets it | Example |
|---|---|---|---|
| **Shared (admin, all users)** | one key used for everyone | an admin, on the existing admin Connections screen | Gemini, Anthropic, Yahoo |
| **Per user** | each user has their own key, used only for that user | the user, on a new "My connections" screen | **Angel One** (a personal brokerage account) |

**An admin chooses, per service, on the Connections screen** which of the two applies: a **Scope** switch, "Shared (all users)" or "Per user". Every service
starts as Shared, so nothing changes until an admin flips it. Proposed first change: Angel One = Per user.

- **Shared:** only the admin sets the key; users have no field for that service.
- **Per user:** the admin screen shows no key field for that service. Each user opens the **Connections** menu and sets their own values there.
- **Switching** a service from Shared to Per user (or back) keeps the stored keys (encrypted, unused) until someone removes them; see D18.

**Data model (additive migration, owner approval and a backup first):**
- `wealth_connections` (today: one row per provider = the shared key) gets a `scope` column (`shared` or `user`, default `shared`), so existing rows behave
  exactly as now. The admin save route and the `ThirdPartyDto` / `ThirdPartySaveRequestDto` gain a `scope` field (build `wealth-common` first).
- **New table `wealth_user_connections`**: `user_id` + `provider` (primary key), `credential_enc`, `key_hint`, `enabled`, `last_status`, `last_checked_at` and the
  GrowX audit columns. A user's row is encrypted with the same `WEALTH_CONFIG_KEY`. (D12 compares this with a `user_id` column on the existing table.)

**Which key is used for a call:** if the provider's scope is **Shared**, the shared row; if it is **Per user**, the signed-in user's own enabled row; if that is
missing, "setup required". There is **no fallback** between the two: a Per user service never uses a shared key, and a Shared service never uses a user's key.

**Screens**
- **Admin: Settings > Connections** (today's screen): the list gains a **Scope** switch per service (Shared / Per user). For Shared services it keeps the key
  field; for Per user services it shows, per user, "key set / not set" and the last test result.
- **Users: a new "Connections" menu entry** (not admin only): lists only the Per user services, each with a form for the user's own values (for Angel One:
  API key, client code, PIN, TOTP secret, MAC), an on/off switch, a Test button and Remove. Added as a menu row in the new migration, so the owner controls
  who sees it through the existing role menus.

**Who can see and change what:**
- A user sees and changes **only their own** rows. Nobody, admin included, can read back anyone's key.
- An admin manages the shared rows and can see, per user, **whether** a user has a key set and whether the last test passed (never the key or its hint).
- Routes (proposed): admin `/wealth-service/api/v1/admin/connections/...` (as today) and user `/wealth-service/api/v1/connections/mine/{list,save,test,remove}`;
  the BFF mirrors them. The BSS takes the user id from the signed-in token, never from the request body.

**What this changes for Angel One**
- The view becomes **"my Angel One"** for any signed-in user, not admin only. Holdings are personal financial data: a user can never see another user's.
- The login throttle (D3) is counted **per user**.
- **Each user needs their own SmartAPI app and API key, with the BSS VM address `140.245.200.17` registered as the static IP in that app.** Whether Angel One
  lets several apps or clients share one static IP is **not verified** (D15); the owner's app already works from that address.
- A user's PIN and TOTP secret are typed on the screen (so the transport point in section 5 applies to every user).

## 4. Settings

**Where the credentials live:** the `angel-one` row of `wealth_connections`, entered on the Connections screen and kept encrypted. No `ANGEL_*`
environment variables and no GitHub secrets for Angel One.

Angel One needs five values: API key, client code, PIN, TOTP secret and MAC address (`02:00:17:02:c6:d6`, the BSS VM's). The table holds **one** credential
text per provider, so the five are stored **together as one JSON text** in `credential_enc` (about 130 characters, under the 500 limit), encrypted as one
value. The BSS packs and unpacks it; the browser sends the five fields, never reads them back, and the hint shows only the last 4 characters of the API key.
This needs **no schema change** (decision D8 compares it with extra columns).

New BSS setting needed on the server (not for Angel One only): `WEALTH_CONFIG_KEY`, a base64 key of 16, 24 or 32 bytes, set once in the BSS container
(it is already read by `SettingsCipher`). It is the one secret that goes through GitHub secrets and `deploy.yml`.

"Setup required" in the view now means: the row is off, has no credential, or the packed credential is missing one of the five values.

## 5. Security rules

- No logging of PIN, TOTP secret, token, API key or response bodies; client code masked.
- Read only: no order endpoint is referenced anywhere in the code.
- A user can only ever read **their own** Angel One account: the key row is chosen by the user id in the token, checked in the BSS (the BFF is not trusted
  alone). Nobody, admin included, can read back a stored credential.
- **Login throttle (D3):** because repeated wrong-PIN logins can lock the account, the view allows at most N login attempts per window, using the existing
  `LoginRateLimiter` counters in Redis. Proposed: 3 attempts per 15 minutes.
- Secrets exposed in chat on 2026-11-26 (PIN, TOTP secret, client code, API key) **must be rotated before they are entered** on the Connections screen.
- **Transport (D10):** the five values pass browser -> Vercel -> **BFF -> BSS**. Verified 2026-11-26: server 65 listens only on ports 80 and 8080 and Apache
  has no SSL module, so the BFF serves **plain HTTP only**. A PIN and TOTP secret typed on the screen would cross the internet unencrypted between Vercel and
  the BFF. (The login password already travels that way today.) Put HTTPS on the BFF (or another encrypted route) **before**
  anyone enters the Angel One credentials. The BFF to BSS leg is on the private network.
- The credential is never returned by any route and never logged; the screen shows only "set" and the last 4 characters of the API key.
- `WEALTH_CONFIG_KEY` must be backed up: if it is lost, every saved credential becomes unreadable and has to be entered again.
- The registered address must stay fixed: confirm in the Oracle console that `140.245.200.17` is a **reserved** public IP. SmartAPI allows changing the
  address only once a week.

## 6. Tests

- Unit (BSS, mocked Feign client): missing settings, login ok + three calls ok, login rejected, one data call failing, throttle exceeded (per user), user A never receives user B's data or key, a Per user service never uses a shared key and a Shared service never uses a user's key, switching the scope changes which key is used without deleting any.
- TOTP unit test with the RFC 6238 vector (secret `12345678901234567890`, time 59 s, 6 digits = `287082`).
- No test calls the live Angel One API. The live check after deploy is one admin call, reported with counts only.
- Run the tests and report the totals before claiming anything works (rules.md section 7).

## 7. Steps and approval gates

| # | Step | Approval needed |
|---|---|---|
| 1 | This plan reviewed; decisions D1-D7 answered | owner |
| 1b | Migration draft (next free number; `0059` and `0060` are taken) (`scope` column + `wealth_user_connections`), reviewed by the owner; applied to the live database only after a backup | **yes** (database change) |
| 2 | Common: DTO and error code, built and installed first | no (local) |
| 3 | BSS code and tests | no (local) |
| 4 | BFF code and tests, then the UI page | no (local) |
| 5 | Commit; push `wealth-common` first, then `wealth-bss`, `wealth-bff`, `wealth-ui` | **yes** (BFF and BSS pushes start a deploy) |
| 6 | Owner rotates the PIN and TOTP secret; owner creates `WEALTH_CONFIG_KEY` (a random base64 key) and keeps a backup | owner |
| 7 | BSS `deploy.yml` passes `WEALTH_CONFIG_KEY` (GitHub secret); BSS deploy (this also puts the Connections screen routes live) | **yes** |
| 8 | HTTPS on the BFF route (D10) | **yes** |
| 9 | Vercel deploy of the UI (Connections form for Angel One, Angel One page) | **yes** |
| 10 | Owner enters the Angel One values on the Connections screen, switches it on, presses Test; live check of the view as admin (counts only) | owner, then me |

Rollback: the view is read-only and adds no data, so rollback is redeploying the previous BSS image (the deploy script already rolls back on a failed health
check) and removing the UI page.

## 8. Risks

| Risk | Mitigation |
|---|---|
| Wrong PIN attempts lock the Angel One account | one login per call, no retry, throttle (D3) |
| Registered IP changes | reserved public IP; do not stop/start the VM carelessly |
| BSS clock drift breaks TOTP | the VM clock was correct in the test; keep time sync on |
| Angel One slow or down | short timeouts, one clear error, no effect on the rest of the app |
| Credentials typed over plain HTTP | HTTPS on the BFF first (D10) |
| `WEALTH_CONFIG_KEY` lost | backup; entering the credentials again is the recovery |
| BSS container memory is at 94 % at peak (load test) | this feature adds very little memory; consider the container limit change from the load-test report |

## 9. Decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| D1 | First version: view only, or also a scheduled sync into the database? | View only now; sync as a second plan |
| D2 | Error code for an Angel One failure: reuse an existing `BaseError` code or add a new one in `wealth-common`? | Add one new code, named for the failure |
| D3 | Login throttle on the view (attempts per 15 minutes)? | 3 |
| D4 | Pass Angel One's JSON through as-is, or typed DTOs? | Pass through (same as the old app, least code) |
| D5 | Send `X-ClientLocalIP` / `X-ClientPublicIP`? (tested only with them) | Yes, from the settings, and re-check Angel One's current docs |
| D6 | Secondary static IP `129.225.80.168` in SmartAPI: whose is it? | Remove it if it is not yours |
| D7 | UI placement | Tools menu, admin only, as in the menu map; the credentials form is on the existing Settings > Connections screen |
| D8 | Five values in one encrypted JSON credential (no schema change) or extra columns on `wealth_connections` (a migration)? | One JSON credential |
| D9 | What does Test connection do for Angel One: only check the address answers (today), or do a real login? A real login is one attempt on the account per click. | Real login, one attempt, counted by the throttle (D3) |
| D10 | Put HTTPS on the BFF before any credential is entered? | Yes, required |
| D11 | Is the whole Connections feature (migration 0058 is applied, but the code is not deployed) part of this plan's deploy? | Yes: it is a prerequisite |
| D12 | Per-user keys in a **new table** `wealth_user_connections`, or a nullable `user_id` on `wealth_connections`? | New table (the existing rows and queries stay untouched) |
| D13 | The admin switches each service between **Shared** and **Per user** on the Connections screen (no "both"); default Shared; Angel One set to Per user? | Yes |
| D18 | When an admin switches a service's scope, are the keys already stored kept (unused) or deleted? | Kept, and removable explicitly; a confirmation before the switch |
| D19 | New "Connections" menu entry for non-admin users (a menu row in the new migration), shown only when at least one service is Per user? | Yes |
| D14 | Angel One view open to **every signed-in user** (their own account), not admin only? | Yes, since the credentials are personal |
| D15 | May several users' SmartAPI apps share the one static IP `140.245.200.17`? | Check Angel One's rules before inviting other users |
| D16 | May an admin see, per user, whether a key is set and the last test result (never the key)? | Yes |
| D17 | Bind each encrypted credential to its owner (user id and provider as extra authenticated data), so a copied row cannot be decrypted for another user? | Yes |
