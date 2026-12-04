# Connect Gmail, read balance alerts (plan, draft)

Owner request, 2026-11-27: "start connect gmail like sso in connection", then "connection table main, common connection, user connection, that's all" (section 2).
Status: **phase 1 built locally 2026-11-27 (owner: "done imple"); nothing applied to Neon, nothing committed, pushed or deployed.**
Built: migration `0065_gmail_connection.sql`, `wealth-common` DTOs and error codes 6035 to 6038, BSS (client, service, two DAOs, controller), BFF (seven POST endpoints), UI (Connect Gmail card on a new My connections page, callback page, admin Google client card in Connections).
Changes from the draft: the callback is `/my-connections/gmail/callback`; the Gmail user card is on the new **My connections** menu (not admin only), the Google client card is on Settings > Connections (admin); **today's keys are not copied** into the common table in this phase (no second copy that could drift), so the existing providers keep their key in `wealth_connections` until a separate, approved move.
**Phase 2 built locally 2026-11-27 (owner: "read and extract logic, do it", then "Transactions to a review list"):** the owner's own mailbox was read (alert mails only; no content kept) and the wordings found are HDFC UPI debit, HDFC credit card debit, slice debit, slice UPI credit and slice NEFT credit (`BankAlertParser`). **No alert states an account balance except the slice UPI credit ("Avl. Bal."), which is shown in the read result and never saved.** A read (`gmail/fetch`) searches only transaction-alert subjects of the last 35 days (never OTP or service mails), at most 100, and saves each as a `wealth_transactions` row (`external_ref gmail:<message id>`, so a mail is read once; `review_status` pending; account set only when exactly one account of that bank ends in those digits). `gmail/pending` lists them and `gmail/review` accepts or dismisses one; no table was added. Accepting records the transaction as confirmed and does not change a balance.
**Phase 3 built locally 2026-11-27 (owner: "file read statements"; chose automatic PDF reading from Gmail and approved adding Apache PDFBox 3.0.2 to the BSS):** statement PDFs arrive locked (slice savings: date of birth DDMMYYYY; Roarbank card: PAN). The user's PAN and date of birth are kept **inside the encrypted `gmail-user` credential** (no new table), never logged or returned (the status shows only that they are saved), kept through a reconnect, and removable. `gmail/statements` searches statement mails of the last 70 days from five known senders (no duplicate copies, at most 10 mails), downloads each PDF **into memory only**, opens it with no password, then the date of birth, then the PAN (`StatementReader`, 8 MB cap), and returns labelled figures (Closing Balance, Total Amount Due, Minimum Due, Credit Limit and similar) to be checked. Nothing is saved: no figure, no PDF, no text. **The statement layouts were not seen** (the PDFs need the owner's passwords), so the figures come from generic labels; a layout that does not match gives nothing until a sample of its text is shared.
**Phase 4 built 2026-11-27 (owner: "statement in table, dynamic save in one column and split here"; migration 0070 applied to Neon with the owner's approval):** table `wealth_statement_figures` (user, mail reference, source file name, `figures jsonb`, read time; unique per user, mail and file, so reading again replaces the figures). Each statement's labelled figures are one JSON object in the single `figures` column, so any bank's labels fit with no new column; `gmail/statement-list` returns the rows and the screen builds its columns from the labels it finds. The HDFC card statement layout (password: first four letters of the name plus DDMM of the birth date) is read from the real file. Figures are shown, never added to a balance.
**Phase 5 built 2026-11-27 (owner: "in transaction add dashboard, filter; after reading transaction from pdf move to table", then "every transaction need to save in table"):** every transaction row of an opened statement goes to the existing `IfBankImportService` (source `statement`, reference `stmt:` plus a hash of mail, file, row), which stores it in `wealth_transactions`, matches one already there, sends a row in doubt to the Data quality screen, or skips one read before, so no row is dropped and the read shows the four counts. The HDFC card layout is read from the real file (6 of 6 rows); another layout is read by a general dated-amount rule and marked not sure, so it goes to review. The Transactions page has a dashboard (`transactions/summary`: money in, out, net, count, by category, by account and by month, for the same filters, leaving out transfers, copies and dismissed entries). No new table.
**Not built:** the daily job (it needs `runJob` and the owner's go-ahead), HDFC credit alerts and slice credit-card payment mails (no sample read), the Roarbank statement amount due (it needs a decision on where an outstanding amount is stored), and a balance saved from an alert. Also open: the migration needs the owner's go-ahead and a Neon snapshot of `wealth_connections` before it is applied; the Google OAuth client must be created and entered.
Why Gmail and not an aggregator: no free production API gives Indian bank balances; the bank's own alert emails do (checked 2026-11-27).

## 1. What the owner sees

- Settings > Connections gets a **Gmail** card for every signed-in user (not admin only: it is the user's own mailbox).
- **Connect Gmail** sends the browser to Google's consent page (read-only mail access) and back. The card then shows "Connected as <masked email>", the last read time and **Test**, **Fetch now**, **Disconnect**.
- A fetch reads only the bank alert emails (a Gmail search per bank), parses bank, account last four digits and balance, and sends each balance to the existing balance ingest for that user. An email that cannot be matched to one of the user's accounts is not saved: it goes to a review list.

## 2. Tables: the three-part connection model (owner, 2026-11-27: "connection table main, common connection, user connection, that's all")

No Gmail-only table. Gmail uses the model already designed in the Angel One plan (section 3.4, `2026-11-26-angel-one-integration-plan.md`):

Owner rule (2026-11-27): "api config in main with that pk: if a single api key is enough, no need for user, it goes in common; if it is user based, it goes in user connection." Three tables, nothing else:

| Part | Table | Holds |
|---|---|---|
| **Main** | `wealth_connections` (exists, 0058), PK `provider` | the API **config** only: label, base URL, on/off, priority, last test, and a `scope` column (`shared` or `user`, default `shared`). It decides where the key lives |
| **Common** | `wealth_common_connections` (**new**), PK `provider` | the **one key for everyone** when `scope = 'shared'` (encrypted value, key hint) |
| **User** | `wealth_user_connections` (**new**), PK `user_id` + `provider` | each user's **own key** when `scope = 'user'` (encrypted value, hint, enabled, last status, last checked) |

A provider's key is in exactly one place, chosen by its scope; there is no fallback between common and user. Gemini, Anthropic and Yahoo stay `shared` (one key is enough). Angel One is `user`. **Gmail is both parts of one flow:** the Google client id and secret are one key for everyone, so they sit in **common** (the `gmail` main row is `shared`); but each user's mailbox token cannot be shared, so it sits in **user**. To keep "a key is in one place" true, the user token is a second provider row `gmail-user` (`scope = 'user'`) whose app credentials are read from `gmail`. This and the three-table split are the points to confirm in section 7.

Moving today's keys: `wealth_connections` already holds `credential_enc` for the shared providers. **Phase 1 does not copy them** (a copy would drift while the code still reads the old columns). Moving them to `wealth_common_connections`, switching the readers and dropping the old columns is a separate step, with the owner's approval and a snapshot.

The Angel One plan (section 3.4) already describes `scope` and `wealth_user_connections`; whichever feature is built first creates the shared pieces and the other reuses them.

Gmail's use of the user row, without new columns:
- `credential_enc`: the **refresh token and the Google account email**, packed and encrypted together (AES-GCM, `WEALTH_CONFIG_KEY`); never returned to a screen. The card shows the email masked.
- `last_checked_at` is the last read time, the start point of the next search, so a mail is read once. `last_status` is `ok` or `failed`; a token Google refuses is `failed` and the card asks to reconnect.
- `enabled` is the on/off switch. No access token is kept (memory only, under an hour). No mail body, subject or sender is stored.

## 3. Flow (BFF, BSS, UI; all POST, as the rules require)

1. UI calls `admin`-free `gmail/connect-url` through the pass-through; the BSS builds Google's consent URL with scope `gmail.readonly`, `access_type=offline`, `prompt=consent` and a signed, short-lived `state` that carries the user id.
2. Google redirects to one UI route (`/my-connections/gmail/callback`); it forwards code and state to `gmail/connect-finish`.
3. The BSS verifies `state` and the user, exchanges the code with the common client id and secret, reads the Google account email, saves the user's `wealth_user_connections` row for `gmail` (replace if one exists).
4. `gmail/status`, `gmail/test` (token refresh works), `gmail/fetch` (search, parse, ingest), `gmail/disconnect` (revoke at Google, delete the row).
5. A daily job fetches for every `connected` user, inside `IfApiUsageService.runJob`, and every Google call is counted as external usage (provider `gmail`) at one place (rules 11).

## 4. Parsing and safety

- One parser class per bank, driven by constants (sender address, subject pattern, amount pattern), added with a sample email per bank. Sample emails are supplied by the owner with numbers blanked.
- Matching: bank plus last four digits against the user's `wealth_accounts`; exactly one match saves, otherwise review list. Never creates an account.
- The ingest is the existing balance path, so its checks (no `pending_reconciliation`, appended not overwritten) apply unchanged.
- Never printed or logged: tokens, mail text, full addresses. Masked email in logs.

## 5. Tests

PGlite for the table and the ingest hand-off; BSS service tests with a fake Google client (consent URL, bad `state`, code exchange failure, revoked token, parse of each sample, no match, two matches, one read per mail); UI type-check and the four states on the card.

## 6. Order of work after approval

1. Owner creates the Google OAuth client and approves the migration (`scope`, the two new tables, the copy of today's keys, the `gmail` and `gmail-user` rows); a snapshot of `wealth_connections` first.
2. Migration, applied with the one-off runner, recorded in the ledger.
3. BSS (client with Gson and `HttpClient`, no new dependency unless approved), BFF, UI.
4. Local run with the owner's own Gmail as the only user, then ask before any deploy.

## 7. Needed from the owner

- **Approval:** the migration (`scope` on the main table, the `gmail` and `gmail-user` rows, `wealth_common_connections` with the copy of today's keys, `wealth_user_connections`), the new BFF/BSS endpoints. A snapshot of `wealth_connections` is taken first because keys are copied.
- **Confirm:** three tables (main config, common key, user key), with Gmail's app credentials in common and the user token in user.
- **Google OAuth client** (Web application, Gmail API on): client id and secret entered through Connections, never in chat or a file. Redirect address = the UI callback above for the Vercel address and the local one.
- **Publishing status:** in "Testing" a refresh token lasts 7 days (weekly reconnect); "In production" avoids it, with an unverified-app warning for a small number of users. Confirm in the console.
- **Banks and one sample alert each** (numbers blanked).
- **Open point:** `state` is signed and stateless (no Redis or table needed); if the owner prefers a stored one-time state, it goes through the nexus.
- The migration number is the next free one at approval time (0065 is held by the nexus refresh-time draft).
