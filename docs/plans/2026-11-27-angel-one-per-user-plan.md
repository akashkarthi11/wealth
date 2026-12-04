# Plan: Angel One as a per-user connection (Common keeps only the config)

Date: 2026-11-27. Status: **waiting for the owner's approval**. Nothing is built.

## 1. Owner's request
"Gmail goes inside Connections; Angel One is user based, so only the config is in Common, and the client id goes to the user."

- **Gmail** (done in the UI, no data change): the Google client (client id and secret) is now a row of the Connections list in Common, opened with Edit, instead of a separate card above it.
- **Angel One** (this plan): every user has their own Angel One login, so the login belongs to the user, as the Gmail mailbox does.

## 2. What exists today
- `wealth_connections` row `angel-one`: base URL, on/off, priority, `auto_fetch`, `owner_user_id`, the **one shared login** (`credential_enc` = API key, `credential_extra_enc` = client code, PIN, TOTP secret) and the last fetch note. The daily fetch and "Fetch now" read that one login and write the holdings to **that one owner's** demat account.
- 0065 already has what a per-user provider needs: `wealth_connections.scope` (`shared` or `user`), and `wealth_user_connections` (one row per user and provider, the encrypted credential, the last check). `gmail-user` ("Gmail mailbox (per user)") is the working example.

## 3. Design
- **Common (admin):** the `angel-one` row keeps only the config: address, on/off, priority, auto-fetch switch. Its `scope` becomes `user`. The shared login fields leave the Common editor.
- **Mine (each user, Connections > Mine):** an **Angel One** card next to Gmail: the user enters their own API key, client code, PIN and TOTP secret (encrypted, never shown again, like the Gmail passwords), with Test, Fetch now and Disconnect. The holdings and cash go to **that user's own** demat account.
- **Daily fetch:** runs for every user who has a saved Angel One login and has auto-fetch on, one user at a time, each failure noted on that user's row only.
- **The current shared login** is moved to its owner's own row (`owner_user_id` user) once, by a data migration, so nothing is lost; the shared copy is then cleared. Needs the owner's approval before it runs.
- Same rules as now: the login is never logged or shown; balances only change through the existing holdings and cash writes; every call is counted in API usage per user; the nexus cache of that user is evicted after a fetch.

## 4. Needs approval
- A migration: set `angel-one` scope to `user`, copy the current login to the owner's `wealth_user_connections` row, clear the shared copy. No new table.
- Code: BSS (per-user save, test, fetch, the daily loop over users), BFF routes, UI cards. Tests for each.

## 5. Questions for the owner
1. Move today's shared login to its owner's own row (and clear the shared copy)? (recommended)
2. Should every user see the Angel One card in Mine, or only users an admin allows?
