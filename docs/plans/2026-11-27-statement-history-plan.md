# Statement history (Transactions submenu): plan, draft

Owner request, 2026-11-27: "if lock, show in a submenu Statement history in the Transactions menu: show the list of read, uploaded and received statements".
Status: **draft, waiting for the owner's answers**. Nothing built for this yet.

## 1. What exists today
- Statements are read from Gmail on demand (`Read statements`, with the saved PAN, date of birth and name letters). A statement that opens has its figures kept in `wealth_statement_figures`
  (one row per user, mail and file; migration 0070). A statement that stays **locked** leaves no row: it is only counted ("1 still locked") and now named in the warning on Connections.
- There is no upload of a statement, and no list of statements received.

## 2. Design
**Menu.** A submenu row `statement-history` ("Statement history") under Transactions (`parent_key = 'transactions'`), like Settings has its submenus. One menu-row migration; a user sees it when their role has it.

**Screen** `/transactions/statements`: a list, newest first, one line per statement: bank or file name, received date, where it came from (**Gmail**, **uploaded**), the state, and when it was read.
- **Opened**: shows its figures (the same table the From Gmail section shows) and how many transactions it added (when the statement line readers exist).
- **Locked**: a clear "Locked" badge with the reason ("the saved PAN, date of birth and name letters did not open it") and two actions: **Try a password** (typed once for this file; optionally saved) and **Upload an unlocked copy**.
- **Failed**: could not be read (not a statement, damaged file), with the reason.
- Filters: all, opened, locked, uploaded, received. Search by name.

**Storage: no extra table.** The history is `wealth_statement_figures` with four added columns: `origin` (`gmail` or `upload`), `status` (`opened`, `locked`, `failed`), `received_at` (the mail date or the upload time) and `file_name`.
A locked or failed statement is a row with empty figures. Existing rows become `gmail` and `opened`. Additive only. The PDF itself is never stored: it is opened in memory and dropped.

**Upload.** A PDF (up to 5 MB) chosen in the browser with an optional password (used for that file only unless the user ticks "keep it"). The BSS opens it in memory, keeps only the figures and the history row, and
runs the same duplicate and review rules as Gmail statements (nothing is added twice; a doubtful line goes to Data quality).

## 3. What I need to build it
- A migration: the four columns and the menu row (needs the owner's approval).
- BSS: record locked and failed statements in the Gmail read, a list API, an upload API, a one-time password retry. BFF routes. UI screen.
- The other session is working on the same statements code (figures table, Data quality tabs, statement components), so this is built on top of its latest files, not around them.

## 4. Questions for the owner
1. Keep the history in `wealth_statement_figures` with four added columns (no new table), as above?
2. Include the upload in this step, or first only the history of what Gmail received?
3. Should a password typed for a locked statement be saved for next time, or used once?

## 5. Decisions and build status (2026-11-27)
Owner answers: history in `wealth_statement_figures` with four added columns (no new table); upload included with the history; a typed password is used once, saved only when "Keep it" is ticked and it opened the file.
Built and tested locally (BSS 319 tests, BFF 87, PGlite migration test, tsc clean): `POST /gmail/statement-history`, `/gmail/statement-upload` (PDF up to 5 MB on the server, 3 MB in the browser), `/gmail/statement-retry` (locked Gmail statements only), the Statement history screen under Transactions (`/transactions/statements`), and locked statements recorded as history rows by "Read statements".
Kept passwords: up to five, newest first, in the same encrypted block as the PAN and date of birth. An uploaded file is not stored, so a locked upload is opened again by uploading it again.
**Not applied:** migration `0071_statement_history.sql` (with 0068 and 0069) is waiting for the owner's approval on Neon. Until then the new columns do not exist there, so "Read statements" and the history fail on Neon.
