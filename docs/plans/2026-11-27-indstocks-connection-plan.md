# Plan: INDstocks (INDmoney) as a per-user connection, read-only holdings

Date: 2026-11-27. Status: **phase 1 (the connection) built locally 2026-11-27 (owner: "add to connection and integrate like angel one"); migration 0075 not applied to Neon, nothing committed, pushed or deployed. Phases 2 to 4 (holdings) wait for the API facts in section 5.**

Built in phase 1: migration `0075_indstocks_connection.sql` (one data row), `wealth-common` `IndstocksStatusDto` and `IndstocksSaveRequestDto`, BSS (`IndstocksClient`, `IndstocksServiceImple`, contract, controller; POST status, save, test, remove under `/wealth-service/api/v1/indstocks`), BFF (contract, controller, validator, Feign), UI (`IndstocksCard` in Connections > Mine). The test calls `GET /portfolio/holdings` and reads only the HTTP status: 2xx = working, 401 or 403 = token refused, anything else (429, 5xx, network) leaves the saved result alone and reports a failed call. The token goes only to https (or a local test address). **No holdings are read or saved yet**, because the response fields are unknown.

## 1. Owner's request
"get document related to INDmoney APIs token", then "integrate plan". Goal: a user connects their own INDstocks account with an API token and the app reads their holdings into the Investments and Banks screens, as Angel One does.

## 2. What is known (search only, 2026-11-27)
The docs site `api-docs.indstocks.com` could not be opened from this PC (TLS error), so everything below comes from search summaries and is **unverified**. Section 5 lists what must be confirmed first.

| Item | What was found |
|---|---|
| Official docs | `api-docs.indstocks.com` (api-overview, getting-started, conventions, faq, introduction); product page `indstocks.com/features/api-trading` |
| Token | The user generates it at `indstocks.com/app/api-trading` ("Generate Token"). It is pasted in by hand: no OAuth or sign-in flow |
| Sending it | `Authorization: <token>` on every request, raw, no `Bearer`. Base URL `https://api.indstocks.com` |
| Needs | An INDstocks account with KYC done |
| Static IP | A third-party guide says a static IP can be whitelisted in the API section |
| Rate limit | About 10 requests a second per endpoint, 429 when exceeded (third-party review) |
| Holdings | `GET /portfolio/holdings` (equity holdings in the demat account). A positions endpoint exists |
| Not found | Token validity and expiry, refresh or revoke, the error for an expired token, response fields, funds or cash endpoint, mutual funds |

The API covers INDstocks (Indian equity). That it also covers the INDmoney app's mutual funds, US stocks or deposits is **not stated** and is not assumed.

## 3. What exists today (reuse, do not rebuild)
- `wealth_connections` (main): one row per provider with address, on/off, priority, `scope` (`shared` or `user`), `auto_fetch`. `wealth_user_connections`: each user's encrypted credential, enabled flag, last status and check time. `gmail-user` and `angel-one` (0073) already use the per-user shape.
- Angel One per user: `AngelOneClient` (HTTP and parsing), `BrokerSyncServiceImple` (status, save, test, fetch, remove, the daily run over users, the demat account and holding writes), `IfBrokerUserServiceContract` (five POST routes), BFF pass-through, a card in Connections > Mine.
- `IfApiUsageService.recordExternal` counts every outside call. `SettingsCipher` (AES-GCM) encrypts the credential.

## 4. Design
**Where things live (no new table, no new column):**
- **Common (admin):** a `wealth_connections` row `indstocks` ("INDstocks (broker)", `https://api.indstocks.com`, off, priority), `scope = 'user'`, `auto_fetch`. Admin switches it on and sets the address, as for Angel One.
- **Mine (each user):** an **INDstocks** card next to Gmail and Angel One. The user pastes their token. It is saved encrypted in their `wealth_user_connections` row for `indstocks` and never shown or returned again (a hint of the last 4 characters at most). Buttons: Test, Fetch now, Disconnect.
- **Migration 0075 (data only):** insert the `indstocks` row. No table or column change. Needs the owner's go-ahead and a snapshot of `wealth_connections` first, as for 0065.

**Backend (BSS, then BFF), all POST with the `ApiResponse` envelope, layered as the rules require:**
1. `IndstocksClient` (config): one method per endpoint, token in the `Authorization` header, short timeouts, every call counted through `recordExternal("indstocks", endpoint)`. It never logs the token or a response body.
2. `IndstocksServiceImple`: `status`, `save`, `test`, `fetch`, `remove` for the caller's own token, plus `runDaily` for users with a token and auto-fetch on. A failure is noted on that user's row only (`last_status` `failed`).
3. Holdings write: the same path Angel One uses (the user's demat account, then holdings and cash), so balances only change through the existing writes. Prefer reusing the holding and demat helpers over copying them. Whether to extract them from `BrokerSyncServiceImple` or call them from a new service is decision D2.
4. BFF: pass-through controller and validator (token length and control characters only), Feign client, constants.
5. UI: `IndstocksCard` in Connections > Mine (states: not set up by admin, not connected, connected and working, token refused), wired like `BrokerUserCard`.

**Token handling:**
- A 401 or 403 from INDstocks marks the connection `failed` and the card asks for a new token. The daily run skips failed users instead of retrying every day.
- Expiry is **unknown**. If the token turns out to expire daily, the daily job is pointless and the feature becomes "paste a token, press Fetch now". Do not build the daily job before the answer is known (phase 3).
- Never printed, logged, committed or sent to the BFF in a response. A removal deletes the row's credential.

**Static IP:** if the account requires a whitelisted IP, only the **BSS** may call INDstocks, from its fixed outbound address (the Angel One plan records `140.245.200.17` for the BSS; confirm it before registering it). A local run from this PC will not work unless this PC's address is also registered, so local testing may need a manual token on the server or a whitelist entry.

## 5. Phases and what must be confirmed first
**Phase 0, facts (no code).** The owner opens the four doc pages in a browser and sends the text of: the FAQ answer "How long is my access token valid?", the holdings response (fields, types, a blanked sample), any funds or cash endpoint, the error body for a bad or expired token, and the static IP rule. Also: does an INDstocks account hold anything the app does not already show from Angel One or the bank statements?
**Phase 1, connection.** Migration 0075 (after approval), client, service (`status`, `save`, `test`, `remove`), BFF routes, UI card, tests. Test calls a cheap read endpoint to prove the token works.
**Phase 2, holdings.** `fetch` reads holdings, maps each to the existing holding fields, writes them to the user's demat account, evicts that user's nexus cache, and shows the count and time. Cash only if a funds endpoint is documented.
**Phase 3, daily run.** Only if tokens last long enough to make it useful. Runs inside `runJob`, one user at a time.
**Phase 4, optional.** Positions or orders history. Order placing is out of scope for good: this stays read-only.

## 6. Tests
- BSS service tests with a fake client: save and never return the token, a refused token marks `failed`, a user cannot read or change another user's row, holdings are written once per fetch (a second fetch replaces, not doubles), an empty response changes nothing, the call is counted per user.
- Client tests against a local stub server: header format, timeouts, 429 handling.
- BFF controller and validator tests; UI `tsc` and the four card states; PGlite test that the migration adds only the row.

## 7. Risks
- All API details come from search summaries until phase 0 is done.
- The token may expire quickly or tie to an IP the app cannot use.
- A second broker brings duplicate holdings if the same shares are also in an Angel One or bank statement import. Holdings must be keyed by the demat account so they do not merge with another broker's.
- INDmoney the app and INDstocks the API are different surfaces; the user may expect mutual funds or US stocks that the API does not give.

## 8. Needs the owner
1. Approval of this plan, and of migration 0075 (a data row) with a snapshot first.
2. The phase 0 facts above (doc text, or a token generated and tested later by the owner, never pasted into chat).
3. Decisions: **D1** show the card to every user or only users an admin allows (same question as Angel One). **D2** reuse the Angel One holding writer by extracting it (touches `BrokerSyncServiceImple`, which another session is changing) or write a parallel one (more code, no clash). Recommended: parallel first, merge later. **D3** which demat account a user's INDstocks holdings go to (a new "INDstocks" demat account per user, recommended, or an existing one).
