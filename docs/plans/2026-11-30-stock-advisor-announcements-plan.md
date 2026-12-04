# Stock Advisor: announcements and news collection plan (2026-11-30)

Owner request: "Announcements and news plan for this." Part of `2026-11-29-stock-advisor-plan.md` (evidence phase). This is a plan only; nothing is built until approved.
No database change (plan section 17). Same shape as the statements collector already built: admin, common to all users, background, only-new, shown in Connections > Common > Stock evidence.

## 1. What the agents need from it

Bull and Bear argue from evidence. Announcements tell them what the company itself told the exchange: results, board decisions, dividends and record dates, rating changes, management and director changes,
analyst-call dates, press releases. The CIO gate wants a fresh `corporate_announcement` source per share (45 days, plan section 3). "News" in the old app was the same NSE feed; there is no paid news provider.

## 2. What NSE gives (tested from the BFF server on 2026-11-30)

| Source | Result | Use |
|---|---|---|
| Per-stock API `www.nseindia.com/api/corporate-announcements?index=equities&symbol=HAL` (redirects to nseindia.in) | 200. Without dates: whole history (HAL 684 rows back to 2018, 531 KB; ONGC 1.29 MB). **With `from_date=01-10-2026&to_date=30-11-2026`: 19 rows, 17 KB.** | **Primary.** One call per stock, dated, small. |
| Six RSS feeds (`nsearchives.nseindia.com/content/RSS/*.xml`) | All 200. Announcements 701 items (270 KB, all companies, today only); results 3, board meetings 12, corporate actions 3, shareholding 7, annual reports 20. | Not used in v1: recent items only, one company in about 700, and it needs name matching (the old app stored a wrong company once). The per-stock API is exact by symbol. |
| Funds, e.g. `TATAGOLD` | 200 with an empty list `[]` | Funds file no company announcements; stored as "none", as with statements. |

Each API row has: symbol, company name (`sm_name`), ISIN, category (`desc`, e.g. "Change in Director(s)", "Outcome of Board Meeting", "Credit Rating- Others", "Dividend", "Press Release",
"Analysts/Institutional Investor Meet/Con. Call Updates"), a one-line text (`attchmntText`), the filed PDF (`attchmntFile`), time (`an_dt`, "30-Nov-2026 15:38:00" IST), size, and a `seq_id`. `smIndustry` is always null,
so NSE does **not** supply the sector (open item in the main plan stays open).
Categories seen for HAL: Updates, Press Release, Analyst/Investor meets, Change in Director(s)/Management, Trading Window, Financial Result Updates, Shareholders meeting, Record Date, Credit Rating, Dividend.

## 3. Design

**Reuse what exists.** Same flow as `StockEvidenceServiceImple` (collect, status, list; admin only; single background worker; in-memory progress; stale-safe) and the same NSE client style (`NseFilingClient`: allowlisted hosts `www.nseindia.com/.in`, `nsearchives.nseindia.com/.in`, browser-like headers, redirect following). The announcements call is one more method on that client; no new package, no new dependency, no new property except fixed constants.

**Collect.** For every stock anyone holds (the same list the statements collector uses, shares only):
1. Find the newest announcement already stored for that stock (`MAX(published_at)` of its shared rows). First run: look back **90 days**; later runs: from that day (minus 1 day) to today.
2. One dated API call per stock; pause 500 ms between stocks.
3. Drop rows whose `symbol` is not the stock (exact match on the symbol, never a name match).
4. Keep the rows worth an agent's attention (section 4), store each once.
5. A stock with no rows in the window is "none" (normal for quiet companies and for funds); a failed call is "failed" and listed in the note; pressing again tries only the failed ones plus new days.

**Store** in `wealth_stock_advisor_research_sources`, shared (`run_id` NULL), upsert on the existing partial unique `(ticker, url) WHERE run_id IS NULL` (same SQL style as the statement upsert):

| Column | Value |
|---|---|
| `source_type` | `corporate_announcement` (results, board outcomes, dividends, record dates, ratings, directors/management, shareholder meetings, acquisitions); `news` for Press Release and Analyst-meet items |
| `publisher` | `NSE` |
| `title` | category plus company, e.g. "Hindustan Aeronautics Limited: Change in Director(s)" (500 chars) |
| `url` | the filed PDF, `attchmntFile` (unique per filing) |
| `published_at` | `an_dt` as IST timestamp |
| `excerpt` | `attchmntText`, cut to 1,800 chars |
| `evidence` JSON | `{category, seq_id, file_size, source: "nse-corporate-announcements", content_kind: "exchange_listing_text"}` |
| `verification_status` | see question 1; default `unverified` |

The pack builder (later phase) reads these rows newest first, within the freshness limit (announcements 45 days, news 14 days), and caps how many go to the model (plan: at most 12 per stock, so the prompt stays small).

## 4. What is kept (noise filter)

The API is full of routine filings. Skipped by category: "Trading Window", "Newspaper Publication", "Copy of Newspaper Publication", "Loss of share certificates", "Certificate under SEBI (Depositories and Participants) Regulations", "Intimation of Closure of Trading Window",
"Disclosure under SEBI Takeover Regulations" and "Updates"/"General Updates" with no recognised keyword in the text. Kept: everything else. The skip list is a constant, so adding a category is one line. The filter decides only what is stored; it never changes the text of a row.

## 5. Safety

- The announcement text is third-party content: stored as plain text, HTML-stripped, length-limited, and it reaches the model only inside the "untrusted evidence" frame the agent prompts already use. The agent never follows instructions found in it (plan section 19, `lib/pack.js`).
- The PDF is **not** downloaded or read in v1; the model sees the NSE one-line text and the link. Reading PDFs is large, slow and error-prone (open question 3).
- Only NSE hosts are called (allowlist). Download size is small because of the date window; a response over 2 MB is rejected.
- Nothing is printed or logged beyond counts and symbols. No secret is involved (NSE needs no key).

## 6. Screen and API

Reuse the Stock evidence panel (Connections > Common). Under the statements table add a second block, or a second tab "Announcements":
a "Collect announcements" button (admin, same style), the same progress line and bar ("Collecting… 7 of 16 stocks"), and per stock: count stored, newest announcement date and its category, "none" for funds.
New BSS routes beside the existing ones: `POST /advisor/announcements/collect`, `/status`, `/list`; BFF and UI mirror them as with statements. DTOs in common: `AnnouncementRunDto`, `AnnouncementDto` (same pattern as `EvidenceRunDto`/`EvidenceDto`).
Alternative with less code: one button "Collect evidence" that runs statements and announcements in sequence (open question 4).

## 7. Phases (each ends with tests; nothing is pushed until "push")

| Phase | Work | Tests |
|---|---|---|
| A | Client method: dated API call, redirect, host check, size limit; row parser (date, category, text cleaning, symbol check) | Parser on a saved real HAL sample (684-row and dated 19-row shapes), empty list, wrong-symbol row, bad date, oversize, non-NSE redirect |
| B | Noise filter and type mapping; SQL upsert for shared rows; "newest stored" query | Filter table (each skipped and kept category), upsert twice stores once, second run asks only from the newest day |
| C | Collector service (background, admin, status, list), contract/controller; BFF routes | Same set as `StockEvidenceServiceImpleTest`: not admin refused, one already running, stock failing does not stop the others, none vs failed |
| D | UI block in the Stock evidence panel | Typecheck, phone-width check, mock-BFF screenshot |
| E | Real run on the live data (needs the admin to press the button): compare stored rows with a direct API call for HAL and ONGC | Counts in the database equal the filtered API rows; funds show none |

Build, test and deploy exactly as the statements collector was (isolated copies, relay push order common, BSS, BFF, then the UI to Vercel).

## 8. Risks

| Risk | Handling |
|---|---|
| NSE blocks or rate-limits (it does for bots) | Browser-like headers as the working statements client; 500 ms pause; a failure is reported per stock and retried on the next press. It answered every call today from the Oracle servers, not from this PC. |
| NSE changes the JSON | Parser checks the fields it needs; a row without date or file is skipped and counted; the note says how many were skipped. |
| One-line text says little ("has informed the Exchange regarding Change in Director(s)") | That is what NSE gives; the category and date still help. PDF reading is the later upgrade (question 3). |
| Quiet company has nothing in 45 days, so the gate says stale | Correct behaviour for a gate; the screen shows the newest date so the owner can see why. See question 2. |
| Row volume | 90 days is about 20 to 70 rows per stock; 16 stocks about 1,000 rows once, then a few per day. Small. |

## 9. Open questions for the owner

1. **Verification status.** NSE filings are exchange-origin. Statements are the only "verified" type in the plan. Should announcements be `verified` (they come straight from the exchange, but we read only its one-line summary) or `unverified` (safe default, cannot open the gate)? Recommended: `unverified` for news items, `verified` for the exchange's own filing categories, since the gate needs only price, statement and technicals today.
2. **Is "no announcement in 45 days" a block?** Recommended: no. Announcements are context, not a gate requirement; the gate stays price + statement + technicals.
3. **Read the PDFs?** Recommended: not in v1. Later, for results and board outcomes only, a short text extract.
4. **One button or two?** Recommended: one "Collect evidence" button that runs statements, then announcements, then (later) technicals, with one progress line.
5. **How far back on the first run?** Recommended 90 days; 45 are enough for the gate, the rest gives the agents context.
6. **Automatic daily run?** Today collection is a button press. A daily scheduled run needs a scheduler decision (BSS has none for this). Recommended: button now, schedule later.
7. **Funds (TATAGOLD, TATSILV):** NSE lists nothing for them. They stay DATA REQUIRED under the ETF rule until question 3 of the main plan is decided.

## 10. Not in this plan

Technical figures (SMA, RSI, MACD) from the stored closes, sector and company description, the pack builder, and the debate engine are separate phases of the main plan.
