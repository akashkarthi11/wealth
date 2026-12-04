# Plan: read transaction rows from any statement (dynamic, no bank-specific code)

Date: 2026-11-27. Status: **waiting for the owner's answers (section 4)**. Nothing is built.

## 1. Why
The row readers in `StatementReader` are fixed rules for a few layouts (HDFC card rows and a general date-description-amount row). A slice card statement (and any other new layout) shows "No rows found". The owner does not want one reader per bank.

## 2. Design
The BSS sends the **text of one opened statement** to an AI model and gets back a list of transaction rows. The statement is still opened in memory by the existing PDF code; no PDF is stored.

- **Provider:** the shared key already kept in Connections. `anthropic` and `gemini` exist as rows in `wealth_connections` (off, no key). An admin adds the key under Connections > Common and switches the row on. No new table, no new key store.
- **Where it runs:** only for a statement that opened and for which the fixed readers found no rows, and only when the user asks ("Extract rows with AI" on that statement in Statement history / Data quality). Nothing is sent to the AI automatically.
- **What is sent:** the statement text with personal details hidden first: the card or account number (all but the last 4 digits), the customer's name and any PAN, e-mail and phone number found in the text. The merchants, dates and amounts must be sent, because they are the data to read.
- **What comes back:** JSON only: a list of `{ day (YYYY-MM-DD), description, amount, direction (debit/credit) }`. The BSS rejects anything else.
- **Checks before anything is kept:** valid date, amount above zero, description trimmed to the existing limit, at most 500 rows; the sum of debits and credits is compared with the statement's own totals when it has them, and a mismatch is shown to the user as a warning on that statement. A row the checks reject is dropped and counted, never guessed.
- **What happens to the rows:** they are kept as the statement's waiting rows (`lines`, from 0072), exactly like rows from the fixed readers. Nothing reaches Transactions until the user taps **Accept**, and accepting uses the existing duplicate and Data quality checks.
- **Model:** one constant in `WealthServiceConstants` (a small, fast model). No new configuration property and no schema change.
- **Cost and abuse:** one call per tap, a size limit on the text (about 60,000 characters, whole statement or refused), a per-user limit per day, and the call is counted in API usage like the other outbound calls.
- **Failure:** provider off, no key, timeout or an answer that is not valid JSON: the statement keeps "No rows found" and the user sees why. Never an invented row.
- **Audit:** who asked, which statement and how many rows came back (no text, no amounts, no names) in the log; the key is never logged.

## 3. Build
BSS: a client for the provider call (same style as `GmailClient` and `AngelOneClient`), a service method behind `POST /gmail/statement-extract`, the redaction and the checks, tests with a stubbed client. BFF: route and validator. UI: the button and a short "sent to <provider>, personal details hidden" note before the first use. No new package, no new dependency, no migration.

## 4. Owner's answers and what was built (2026-11-27)
- Provider: **Gemini** ("free"). Run: **automatically** during Read statements, upload and password retry, for a statement that opened and has no rows from the fixed readers. No per-tap button.
- Built: `GeminiClient`, `StatementReader.redact / aiPrompt / aiLines`, a call from `GmailServiceImple.openStatement`. Limits: at most 6 statements per read, text up to 60,000 characters, 500 rows, nothing is sent when the provider is off or has no key.
- Every AI row is marked not sure, so **Accept** sends it to the Data quality review instead of saving it directly. The total-against-statement comparison in section 2 is **not built** (statements have no common total to compare with).
- The model name is the constant `GEMINI_MODEL` (not checked against Google's current list); a refused call (for example an unknown model) leaves "No rows found".
- To switch it on: Connections > Common > Add provider (Gemini, address https://generativelanguage.googleapis.com, the key), switched on.
- **Privacy:** Google's free Gemini API terms allow the content sent to be used to improve Google's products. The name (when saved), PAN, e-mail and long numbers are hidden first, but merchants, dates and amounts are sent. Switching the provider off stops all sending.

## 5. Update 2026-11-30: the reader runs on the AI agent, and an AI read button for old statements
- **Provider:** the extraction call now goes to the **ai-agent** on Vercel (Connections, provider `ai-agent`) when it is on; Gemini is the fallback when the agent is off. The agent action `extract_statement` runs the free Nemotron model through the AI Gateway (text only, 60,000 characters, about 4 s for a typical statement) and answers JSON: `rows` and `figures`. Nothing is stored in the agent.
- **What is read:** the transaction rows (as before) and the headline figures (closing and opening balance, total and minimum due, limits, statement balance), the figures kept only when the fixed reader found none. The BSS checks every row and figure again (real date, positive amount, known label, rupee amount with two decimals). Every AI row is marked not sure, so Accept sends it to the Data quality review.
- **Direction check:** when the statement prints a running balance the agent asks for it per row and corrects a debit or credit that disagrees with the balance change (the model got a rent payment wrong in the live test; the check fixed it).
- **Manual AI read:** an opened Gmail statement with no rows shows **AI read** on Statement history. It fetches the PDF from Gmail again (the app keeps no copy), opens it with the saved passwords and runs the same reading. Refused for a locked, uploaded or already-read statement. Route `POST /gmail/statement-ai`.
- **Limits:** the free model allows about 5 calls a minute and a read handles up to 6 statements, so a busy model can leave a statement without rows (read again). A scanned PDF with no text cannot be read. Personal details are hidden before sending; merchants, dates and amounts go to the model provider.
