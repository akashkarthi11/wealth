# Module 13 — Stock Advisor: build plan (draft)

Owner request, 2026-11-29: "Stock Advisor what we did in wealth I need it here — make good plan, we already have data now, so plan accordingly".
Status: **draft, waiting for the owner's answers (section 9). Nothing is built.**
Sources: `docs/plans/2026-11-26-module-migration-plan.md` §17, `docs/migration/api-list.md` (ADV-01 to ADV-25), `tables.md`, `dtos.md`, `screens.md`; old code
`api/_routes/stock-advisor*.js`, `api/_lib/stock-advisor-*.js`, `api/_lib/agent-tools.js`; `docs/stock-advisor-hybrid-deep-research.md`; the database as checked on 2026-11-29.

## 1. What the module is

An admin-only research screen for Indian-listed holdings. For each holding the app collects evidence (price history, NSE filings and announcements, financial statements),
then an AI committee argues it: Bull and Bear over four rounds, then a Chief Investment Officer gives BUY / HOLD / SELL / DATA REQUIRED. Missing or stale evidence forces
DATA REQUIRED, never a guess. It is advice only: no orders, no balance changes, no money movement. Same behaviour as the old app, moved to BSS, BFF and UI.

## 2. What we have now (checked in the database, 2026-11-29)

| Fact | Value | What it means for the plan |
|---|---|---|
| Holdings (`wealth_holdings`) | 16, all active, all NSE: 14 shares (AWL, BEL, COCHINSHIP, HAL, HDFCBANK, IRCTC, IREDA, ITC, LT, ONGC, RECLTD, RELIANCE, TATASTEEL, TRENT) and 2 ETFs (TATAGOLD, TATSILV) | The research universe is real and small: 16 names. No mutual funds, so the MFAPI collector is not needed now. |
| Old table `wealth_positions` | 0 rows | The old debate read holdings from `wealth_positions`. The new run **must read `wealth_holdings` + `wealth_instruments`** (Angel One fills them). |
| Prices (`wealth_instrument_prices`) | 160 rows, all 16 instruments, 26 to 28 Nov 2026, source `angel-one` | Market-price evidence exists already and is kept fresh by the Angel One sync. No new price collector. `wealth_market_prices` and `wealth_price_history` are empty. |
| Advisor tables (13 of them) | **all empty**: runs, messages, reports, sources, predictions, settings, run jobs and the rest | The tables exist, so **no migration is planned**. There is no run history in this database to carry over (see question 5). |
| `wealth_provider_api_keys`, `wealth_api_audit` | 0 rows | Nothing to migrate. Keys move to Connections (section 5). |
| Connections (`wealth_connections`) | 4 rows: angel-one (on), gmail (on), gmail-user (on), indstocks (off). No Gemini row yet | A provider row for the AI model must be added in Connections and switched on. |
| Scheduled jobs (`wealth_scheduled_jobs`) | 5 definitions, no runs | The scheduler module (Scheduled jobs) is not migrated yet; the advisor needs only one job. |
| Already built and reusable | Gemini client (JSON in, JSON out, counted in API usage), API usage screen, Connections with test button, Kafka background-job pattern (Gmail sync), Angel One price and holdings sync | Less new code than the old 4.2k lines suggest. |

**Two findings that change the plan**
1. **The 2 ETFs can never reach a decision as the old rules stand.** For an ETF the old gate requires `expense_ratio`, `tracking_error`, `liquidity_spread`, `nav_premium_discount`,
   `underlying_exposure` and `commodity_drivers`, and no collector in the old code produces any of them. TATAGOLD and TATSILV would always end as DATA REQUIRED. Question 3.
2. **The old model route is gone.** The old debate called `nvidia/nemotron-3.5-lightning-free` through Vercel AI Gateway (5 requests a minute) with Groq as a fallback. The new stack has a Gemini client
   and no gateway. The plan uses Gemini (question 1).

## 3. Design

- **Evidence first, model second.** A collection step gathers evidence for each holding and saves it as sources (`wealth_stock_advisor_research_sources`). The committee only reads that evidence pack.
  The old agents could also call tools mid-debate (search the web, fetch an official page); that is **not** carried over in v1. It is the largest source of failures and cost, and the collection
  step already covers the filings. It can be added later as its own phase.
- **Same evidence rules.** Every source has a type, publisher, URL, published and retrieved time and a verification status. Only a financial statement read from the NSE-filed XBRL may be
  "verified"; Yahoo and any other third-party copy stays "unverified" and cannot open the gate. Freshness limits as in the old contract (price and technicals 36 h, news 14 days, announcements and
  filings 45 days, statements 400 days). The decision gate is `EVIDENCE_READY` only when the required types are all verified and fresh; otherwise `DATA REQUIRED`.
- **The committee** is the old nine steps: Bull and Bear opening, cross-examination, evidence challenge, final position (8 messages), then the CIO. Same prompts in meaning, same JSON answer
  (message, summary, key evidence, main risk, position), same check that a summary comes from its message, same rule that the CIO decision is forced to DATA REQUIRED when the gate is closed.
  Messages are saved one by one with an idempotency key, so a retry never duplicates a step.
- **It runs in the background, with no timeout.** The same design as the Gmail sync: starting a run saves it and publishes a Kafka event; a BSS worker plays the steps; each step is a row in
  `wealth_stock_advisor_run_jobs` (attempts, lease, next time), so a restart resumes where it stopped. The screen polls the run's progress and shows it in progress after a reload. When Kafka is off
  the worker starts directly.
- **Pacing.** One model call at a time per provider, with a pause between calls and a retry later when the provider answers "too many requests". Rough size of one full run: 16 names × 9 calls
  = 144 calls. At the free Gemini limit that is one run a day, not several. The exact limits are checked against Google's current free tier when the provider row is added (not verified yet).
- **Privacy.** Only the ticker and company name and public evidence go to the model. The old pack also carried quantity, current value and value by record type; the plan sends **none of the
  owner's amounts**. Portfolio concentration, if wanted, goes as percentages only (question 4). Keys stay in Connections, encrypted, never logged. Every call is counted in API usage.
- **After the decision** a prediction is saved (`wealth_stock_advisor_predictions`) so a later phase can compare it with what the price did.

## 4. Phases (each ends with tests; nothing is pushed until "push")

| Phase | What | Result you can see |
|---|---|---|
| 1. Evidence | Collectors in BSS for the 14 shares: NSE announcements and results (RSS), NSE-filed XBRL statement (verified), TejHQ end-of-day prices for technicals (SMA, RSI, MACD, volume), Yahoo fundamentals (unverified). Prices come from the stored Angel One prices. One collection job; a run row per collection with its counts. API: `data-collection/run`. Screen: **AI data** (stored evidence with filters). | You open AI data and see the 14 shares' evidence, which is verified and which is not, and how old it is. |
| 2. One debate | The committee for **one chosen holding**: `debate/start`, `progress`, `resume`, `queue`; the run engine, pacing, the gate and the saved prediction. Screen: **Stock Advisor** (pick a holding, Run, watch the steps, read the report: overview, full debate, per-agent). | You run HAL, watch eight messages and the CIO decision appear, and reload mid-run to see it still going. |
| 3. All holdings and schedule | Run for every holding, settings (all or chosen tickers), the schedule (time, frequency, run now) as a BSS job. Cutover note: the schedule is switched on in the same change that turns the old Vercel cron off, so a stock is never researched twice. | One daily run over all 16 names; history of runs with their status. |
| 4. Provider health and cleanup | Provider status folded into Connections (key, on or off, test). Old per-provider key screens and the Fincrux key pool are **not migrated** (question 2). | One place for the keys. |
| 5. Learning (later) | Compare each saved prediction with the price later and against NIFTY 50; the old evaluation tables are there. | Hit rate per call. Needs weeks of runs first. |
| 6. Agent tools (later, optional) | Let the analysts fetch an official page or search the web during the debate, with the old limits (2 rounds, 3 tools). | Deeper answers, more cost and risk; only if phase 3 shows a need. |

## 5. APIs (from the API list)

| Old | New | Phase |
|---|---|---|
| ADV-14 data collection | `advisor/data-collection/run` and the job | 1 |
| ADV-15 AI data | `advisor/ai-data/list` | 1 |
| ADV-01 reports and runs | `advisor/reports/list` | 2 |
| ADV-06, 07, 08, 09, 10 debate | `advisor/debate/start`, `progress`, `queue`, `resume`; the worker is a BSS job | 2 |
| ADV-03, 04 settings | `advisor/settings/view`, `save` | 3 |
| ADV-11, 12, 13, 14 schedule and scheduled run | `advisor/schedule/view`, `save`, `run-now`; the cron is a BSS job | 3 |
| ADV-16 API usage | **already built** (API usage screen) | done |
| ADV-17 to 21 provider status and keys | **already covered** by Connections (key, on or off, test) | 4 |
| ADV-18 provider research (Exa, Massive) | not migrated unless the owner uses it | — |
| ADV-22 to 25 Fincrux key pool | not migrated (question 2) | — |
| ADV-02 agent report record, ADV-05 free-run pilot | not migrated (they were for the old agents and the old free pilot) | — |

About 14 APIs instead of 25. No new table, column or migration is planned. If a table turns out to lack a column the run needs, that is a separate approved change.

## 6. Rules that apply to every phase

- Same layers and one constants file per project; no new packages or helper classes; comments of two lines at most.
- Admin only (as the old app since 2026-11-14); every query filters by user.
- No model answer is trusted: JSON is checked, the CIO decision passes the gate, an unknown decision becomes DATA REQUIRED, an invented evidence reference is dropped.
- No order, balance, transaction or money change is ever made from a decision. Advice only.
- Provider off, no key, quota reached or a bad answer: the step waits and retries; the run shows why; other screens are not affected.
- Tests cover the gate, the freshness limits, the idempotent step save, resume after a stop, and Redis-off and Kafka-off paths.

## 7. Risks

- **Quota.** A free model's daily limit may be below one full run. Mitigation: pacing, a run over a few names at a time, and a setting to choose tickers.
- **NSE and TejHQ endpoints** are third-party and can change or refuse automated calls. Each collector reports its own failure; a failed collector leaves the gate closed instead of guessing.
- **Model quality.** A free model can give shallow or repetitive arguments. The checks stop invented facts but not weak reasoning; phase 5 measures it.
- **Double research** at cutover (old cron and new job both running). Mitigation: the switch in section 4 phase 3.

## 8. What I need from the database and what I do not

No schema change. Phase 1 writes sources and a collection run; phase 2 writes runs, messages, run jobs, reports, predictions. All tables exist and are empty today.

## 9. Open questions for the owner

1. **Model:** Gemini free (public tickers and filings only, so its data terms matter little here), or an Anthropic key for better reasoning at a cost? Recommended: Gemini first.
2. **Fincrux and Exa:** the old notes say Fincrux's free tier returns no statement arrays, and Yahoo plus NSE XBRL replaced it. Drop the Fincrux key pool and the Exa research route?
3. **ETFs (TATAGOLD, TATSILV):** accept DATA REQUIRED for them, or define a smaller required-evidence list for an ETF (price, technicals, news) so they can get a decision?
4. **Portfolio context:** send no amounts at all (recommended), or send each holding's share of the portfolio as a percentage?
5. **Old history:** do you want the old runs and reports from the old database carried over? They are not in this database. I would need the old database address to look, and nothing is lost by skipping it.
6. **Order:** phases 1 and 2 first (evidence, then one debate on one stock), and the schedule only after you have read a few reports. Agree?

## 10. Scaling to 100 stocks, and where it runs (owner question 2026-11-29)

**Checked on 2026-11-29**
- Owner's PC: Ryzen 7 7735HS, 14.8 GB RAM (about 1 GB free while working), integrated AMD graphics, no NVIDIA GPU. From this PC the NSE, Yahoo, Gemini and Groq addresses did not answer.
- Both Oracle servers (BSS `140.245.200.17`, BFF `140.245.251.65`): 2 vCPU, about 1 GB RAM each (350 to 500 MB free), 30 GB disk free, load near zero. Both reached NSE announcements (200), Yahoo fundamentals (200), Gemini and Groq. The NSE filing API answers with a redirect (needs cookies and following redirects, as the old collector did).

**Decision: everything runs on the servers; the model is a cloud API.**
- The BSS worker (already running on the server) collects evidence and plays the debate. No new server, no new process.
- A model cannot run on a server (1 GB RAM) or on the PC (CPU only, shared RAM, laptop, not always on, cannot reach the data sites). The model call goes to Gemini free over HTTPS from the BSS.
- One worker at a time (two at most) so the 1 GB servers keep room for the app; collection is throttled to be polite to NSE.
- An Oracle Always Free Ampere server (up to 24 GB) could host a small open model later: not planned, because capacity is often unavailable and a 7B model on CPU is slow and weaker. Revisit only if the free API limit blocks the daily run.

**The 100-stock funnel (per run)**
1. Collect evidence for all names, no model: the gate stops names with no verified financials (no cost).
2. One short model assessment per name (about 100 calls).
3. Full nine-step debate only for the 16 holdings that changed, and the top names from step 2 (about 25 debates, about 225 calls), or a rotation of 20 debates a day. Unchanged names keep their last report.
Total about 325 calls a run against 900 for a debate on everything. Names beyond the holdings live in `wealth_stock_advisor_settings.selected_tickers` (a watchlist of up to 100, validated against NSE's symbol list); non-held names take prices from the TejHQ end-of-day collector.

## 11. Free online AI for the three agents (owner request 2026-11-29)

**Idea:** each agent is a different free provider, so the nine calls of one stock are spread over three quotas and Bull and Bear are two different models (a truer second opinion). Nothing is paid.

| Agent | Calls per stock | Per day, 16 holdings | Provider (proposed) | Why |
|---|---|---|---|---|
| Bull | 4 | 64 | Groq free | Fast, usually the roomiest daily allowance; free limits are per model and per organisation |
| Bear | 4 | 64 | Nemotron free through Vercel AI Gateway, with the key the old app already has (`AI_GATEWAY_API_KEY` in Vercel project `wealth`, Production, checked 2026-11-29) | Old app's model and route; the old code paced it at 5 requests a minute. It is a gateway key, not an NVIDIA key |
| CIO | 1 | 16 | Gemini free | Strongest reasoning of the free set, and only 16 calls a day |
| Screening call (100-stock funnel) | 1 | up to 100 | whichever has most headroom once limits are read | |

**Not chosen:** OpenRouter free (20 requests a minute but only 50 a day without $10 of credit: enough for the CIO's 16 calls, too small for Bull or Bear); Cerebras (sources conflict, the open free tier reportedly ended July 2026 and now needs a payment method); Mistral (free limits not found).

**Build impact (small)**
- Groq, NVIDIA, OpenRouter, Mistral and Cerebras all speak the same "OpenAI-style chat" format, so **one new client** covers them, next to the existing Gemini client. Each provider is a row in Connections (address, key, on or off, test); no new table or key store.
- Agent to provider and model is a constant map in `WealthServiceConstants` in v1 (no new configuration property). A provider that is off or out of quota makes that step wait and retry, or fall to the next provider that is on; the run shows why.
- Different models obey the JSON format differently: every answer is checked, one repair retry is made, and a step that still fails is retried later, never accepted unchecked.
- Public data only (tickers, names, filings), so the free tiers' data terms matter little.

**Keys found in Vercel (names only, 2026-11-29):** `AI_GATEWAY_API_KEY` (Production, hidden), `EXA_API_KEY`, `MASSIVE_API_KEY`, `FINCRUX_API_KEY`. No Groq key (only `GROQ_ZERO_DATA_RETENTION_CONFIRMED=false`, so the old Groq fallback was off), no Gemini key, no NVIDIA key. The gateway key is hidden, so its value is not readable here; the owner copies it into Connections (the gateway speaks the same OpenAI-style format as Groq, address `https://ai-gateway.vercel.sh/v1`, model `nvidia/nemotron-3.5-lightning-free`).

**Before building:** the owner creates the missing free keys (Groq, Gemini), copies the gateway key from Vercel and adds them in Connections; the exact free limits are read from each provider's own page when the key is created, because published figures conflict.

## 12. Decision 2026-11-29: the AI runs on Vercel (supersedes the provider table in section 11)

Owner: "we are going to use Vercel for running AI".

- **Model access through Vercel AI Gateway**, one gateway for all three agents. Bull, Bear and CIO are three **models** on the same gateway (for example Nemotron free for one, another gateway model for another), not three separate provider accounts. No Groq or Gemini key is needed for the advisor. The Gemini client stays only for statement reading.
- **A thin AI route in the Vercel app** (the `wealth-ui` project): one server route that takes a model, messages and "answer as JSON", calls the gateway, and returns the text. Each call is short, so it fits a Vercel function's time limit. The key stays in Vercel and never reaches the browser, the BFF or the BSS.
- **The debate engine stays in the BSS** (long-running, resumable, no timeout, paced, saved step by step). It calls the Vercel route once per step with a service key, the way the BFF already calls the BSS. Running the whole debate inside a Vercel function is **not** planned: the old app needed a queue, cron and resume code only because of that function time limit.
- **Route safety:** only the BSS can call it (service key, not a user session), a size limit on the request, a per-day call limit, no prompt or answer text in logs, and every call counted in API usage.
- **Key:** the existing `AI_GATEWAY_API_KEY` is in the old Vercel project `wealth` as a hidden secret and cannot be read from outside (a pull returns a placeholder). The new `wealth-ui` project needs its own gateway key (created in the Vercel dashboard, AI Gateway) or the gateway's automatic sign-in for functions running on Vercel; the owner chooses, and I confirm which works before building.
- **Not yet checked:** the gateway's free allowance for each model, and the function time limit of the owner's Vercel plan.
- **Build impact:** one Next.js route handler plus its config, and one small client class in the BSS that calls it. This replaces the planned OpenAI-style chat client and the Connections rows for Groq, NVIDIA and Gemini. Phase 1 (evidence) is unchanged.

## 13. The three agents, BSS to Vercel, stored in our database (owner 2026-11-30)

Owner: "3 agents; the data is stored in the database of our project; the BSS asks Vercel." This section is the concrete design. It adds no table: every agent's output lands in a table that exists.

### 13.1 Flow

```
BSS worker (server, no time limit)
  1. read the saved evidence for the stock (research_sources)          <- database
  2. build the agent's prompt, make a step row (run_jobs, pending)     <- database
  3. POST  https://<wealth-ui>/api/ai/chat   (service key, one call)
                    +-- Vercel route -> Vercel AI Gateway -> model -> answer text
  4. check the answer (JSON shape, evidence refs, summary from message)
  5. save: message + agent output (+ case, + report, + prediction)     <- database, one transaction
  6. next step, until the CIO has decided; run = completed
```

The Vercel route holds no data and no state: model in, answer out. Everything that must be remembered is in our database, so a restart of the BSS or a failed Vercel call loses nothing.

### 13.2 The Vercel route (new, in the `wealth-ui` project)

- `POST /api/ai/chat` (a Next.js route handler, no new npm dependency: it calls the gateway's OpenAI-style address with `fetch`).
- Allowed callers: the BSS only, with the shared service key (`WEALTH_SERVICE_KEY`, already used by the UI project for the BFF). No user session, never called from the browser.
- Request: `{ model, system, user, json: true, maxTokens }`. Response: `{ text, model, promptTokens, completionTokens, finishReason }` or `{ error: code }`.
- Limits: request body at most about 100 KB, `maxTokens` capped, a per-day call cap, one model call per request. Logs hold the model, token counts and duration only, never the prompt or the answer.
- The BSS finds it through a **Connections row** (`vercel-ai`: address, service key encrypted, on or off, the existing Test button). So there is no new configuration property: the address and key are data, like Gemini's. Every call is counted in API usage under provider `vercel-ai`.

### 13.3 The three agents

| Agent | Role | Steps | Input | Output |
|---|---|---|---|---|
| Bull | Strongest honest upside case | 0, 2, 4, 6 (rounds 1 to 4) | Evidence pack, its own earlier messages, the Bear's latest | JSON: message, summary, key evidence refs, main risk, position |
| Bear | Strongest honest downside case | 1, 3, 5, 7 | Evidence pack, its own earlier messages, the Bull's latest | Same shape |
| CIO | Judge | 8 | Evidence pack, all eight messages, the evidence gate | JSON: message, summary, decision, main reason, biggest risk, missing evidence, change conditions, confidence, key evidence refs |

Each agent is a model name in `WealthServiceConstants` (three constants). Bull and Bear never see each other's opening (steps 0 and 1 use the pack only), as in the old app. If only one free gateway model is available, all three use it and the prompts keep them apart; a different model per agent is a cost decision for the owner.

### 13.4 Where every result is stored (existing tables)

| What | Table | Columns used |
|---|---|---|
| The run for one stock | `wealth_stock_advisor_runs` | `run_key`, `ticker`, `stock_name`, `asset_type`, `status`, `next_step`, `total_steps` (9), `last_completed_round`, `last_completed_speaker`, `progress_json`, `last_error` |
| One step to do or done | `wealth_stock_advisor_run_jobs` | `run_id`, `stage`, `step_no`, `status`, `attempts`, `max_attempts`, `available_at`, `locked_at`, `lease_owner`, `last_error`, `payload` (unique per run and stage) |
| What an agent said | `wealth_stock_advisor_messages` | `sequence_no` 0 to 8 (unique per run), `round_no`, `speaker`, `agent_key` (bull, bear, cio), `message_type`, `content`, `summary`, `evidence_refs`, `idempotency_key`, `ticker`, `asset_type` |
| How it was made | `wealth_stock_advisor_agent_outputs` | `agent_key`, `stage`, `round_no`, `provider` (vercel-ai), `model`, `status`, `output` (the checked JSON), `input_hash`, `prompt_tokens`, `completion_tokens`, `started_at`, `completed_at` |
| Each side's case | `wealth_stock_advisor_bull_bear_cases` | `side`, `agent_key`, `thesis`, `key_points`, `risks`, `sources`, `confidence`, `verdict`; filled from each side's final position (steps 6 and 7) |
| The final report | `wealth_stock_advisor_reports` | `user_id`, `run_id`, `run_at`, `report_text` (the CIO's message), `report_json` (decision, gate, confidence, missing evidence, evidence refs) |
| The call for later scoring | `wealth_stock_advisor_predictions` | `action` (the decision), `reference_price` (latest stored price), `horizon_days`, `benchmark` NIFTY50, `thesis_hash` |
| The evidence | `wealth_stock_advisor_research_sources` | as phase 1; each message's `evidence_refs` point at these rows |

The step save is one transaction and is repeatable: `(run_id, sequence_no)` is unique and each message carries an idempotency key, so a retry after a crash saves nothing twice. `estimated_cost_usd` stays empty (free models).

### 13.4a What the owner sees

Stock Advisor reads these tables through the BSS: the run's progress (step n of 9, who is speaking), the eight messages with their summaries, the cases, the CIO decision with its gate and missing evidence, and the evidence each message cited. A reload mid-run shows the run in progress, as the Gmail sync does.

### 13.5 If something fails

| Failure | What happens |
|---|---|
| Vercel route unreachable, 5xx, timeout (60 s) | The step is released with a later `available_at` (pause grows 1, 2, 5, 10 minutes), up to `max_attempts`; the run stays "running" and shows why |
| Gateway or model "too many requests" | Same wait; the route's error code tells the BSS it is a limit, not a fault |
| Answer is not valid JSON or breaks the shape | One repair call that quotes the problem; if it fails again the step is retried later, never saved |
| Answer cites an evidence ref that is not in the pack | That ref is dropped and counted; if the CIO then has no support for BUY or SELL the decision becomes DATA REQUIRED |
| Evidence gate closed | No debate at all: the run ends at once with DATA REQUIRED and the list of missing evidence (no model call, no cost) |
| BSS restarts mid-run | A step whose lease expired is picked up again from the database; finished steps are kept |
| Vercel route turned off or key missing | The run waits and the screen says "AI is off"; no other screen is affected |

### 13.6 Safety

- Evidence text comes from outside (NSE, Yahoo) and is **untrusted**: it is put in the prompt as quoted data with a fixed instruction that nothing inside it is an instruction. A model's answer is only ever stored and shown; it can never trigger a call, a write to money tables or an order.
- Only the ticker, company name and public evidence leave our systems. No owner amounts, no quantities, no account numbers.
- Caps per run: at most 9 steps plus one repair each (18 calls), answers limited in size; per-day cap on the route.

### 13.7 Phases, adjusted

1. **Evidence** (unchanged): collectors, `research_sources`, AI data screen. Needs no key.
2. **The AI path (small, first proof):** the Vercel route, the `vercel-ai` Connections row and its Test button, the BSS client, one stored test step. Proves BSS to Vercel to model to database before the engine is built. Needs the gateway key in the `wealth-ui` project.
3. **The debate:** run, steps, checks, the three agents, cases, report, prediction, and the Stock Advisor screen for one stock.
4. **All holdings, watchlist and schedule** (funnel from section 10).
5. Learning and agent tools: later.

### 13.8 Acceptance for phases 2 and 3

- With the route on and the key set: Test in Connections answers "ok"; one run on HAL ends with 8 messages, a CIO decision, a report row and a prediction row, each agent's model and token counts recorded.
- Stop the BSS mid-run and start it again: the run finishes with no duplicate message.
- Route off: the run waits and says why. Gate closed: DATA REQUIRED with no model call.
- Tests: the gate and freshness, answer checks and repair, step idempotency, resume after lease expiry, the route's caller check and size limit.

## 14. Decision 2026-11-30: the AI agent is the old `wealth` Vercel project (supersedes sections 12 and 13.2)

Owner: "from wealth-ui it goes to BFF, BSS, AI agent (wealth), then returns to the BSS."

```
wealth-ui  ->  BFF  ->  BSS  ->  AI agent (Vercel project "wealth", route /api/agent)  ->  model
                         ^                                  |
                         +------- answer returns to BSS ----+
                         BSS checks it and saves it in the database; the screen reads it back through BFF and BSS
```

### 14.1 Why this is better than a new route in wealth-ui
- The agent code already exists in that project and is tested: the role prompts, the CIO prompt, the JSON envelope parser, the summary check, the evidence gate and the model call (`api/_lib/stock-advisor-debate.js`: `rolePrompt`, `cioPrompt`, `parseModelEnvelope`, `validateSummary`, `extractiveSummary`, `gatedDecision`, `classifyAsset`, `DEBATE_SEQUENCE`). It is **reused, not ported to Java**.
- The key is already there: `AI_GATEWAY_API_KEY` is in that project (Production). No key has to be copied or created, which removes the problem from sections 11 and 12.
- The BSS stays the only writer of our database. The agent service is **stateless**: it reads nothing and writes nothing in the database; the BSS sends everything it needs and gets one checked answer back.

### 14.2 The agent route (new, in the `wealth` project)
- A new entry `agent` in `api/router.js` (that project has one function only, so no new file under `api/`), handler in `api/_routes/agent.js`.
- Caller: the BSS only. A bearer secret in a new Vercel variable (`WEALTH_AGENT_KEY`), compared in constant time, like the old ingest secret. No user session.
- `POST /api/agent {action: "step", ticker, name, assetType, step (0 to 8), gate, evidence, prior[]}` -> `{ok: true, step, speaker, agentKey, round, message, summary, keyEvidence, mainRisk, position, model, usage}`; the CIO step returns decision, mainReason, biggestRisk, missingEvidence, changeConditions, confidence instead of position.
- Failure answer: `{ok: false, code, retryAfterMs}` with codes `AI_DEFERRED` (rate limit), `BAD_ANSWER`, `AI_OFF` (no key), `BAD_REQUEST`.
- `POST /api/agent {action: "health"}` -> `{ok, model, keyPresent}` without a model call, for the Test button.
- **One step per call.** The project's function limit is 60 s (Hobby, region Singapore), and a step is one model call, so it fits; the debate as a whole is driven by the BSS, which has no time limit.
- Changes to the old code are small: export the model call, read the key from the environment only (no database read), accept the evidence and earlier messages in the request instead of loading them, and switch the agent tools off in v1. The old nine-step prompts stay as they are.

### 14.3 What the BSS does (new, Java)
- Finds the agent through a **Connections row** `ai-agent` (address of the project's Production deployment, the secret encrypted, on or off, the Test button). No new configuration property. Every call counted in API usage under `ai-agent`.
- Builds the **evidence pack** from `wealth_stock_advisor_research_sources`, the latest stored price (`wealth_instrument_prices`) and the gate (required evidence types, freshness), and **checks the gate itself**: it never trusts the agent's word that the gate is open. Gate closed: no call to the agent at all, the run ends as DATA REQUIRED.
- Drives the nine steps, one agent call each, with a pause of at least 13 seconds between calls (the free Nemotron model is limited to about 5 requests a minute, as in the old code), retries with growing pauses, resumes from `wealth_stock_advisor_run_jobs`.
- Checks every answer again (decision value, evidence refs present in the pack, sizes) and saves it as in section 13.4: message, agent output, case, report, prediction, in one transaction.
- Stores which model answered and the token counts in `agent_outputs`.

### 14.4 Model per agent
The old code runs all three speakers on one free model (Nemotron through the gateway) with different prompts. v1 keeps that. A different model per speaker is one constant in the agent code later; the gateway offers other models, but whether any is free is not checked, so it stays a cost decision for the owner.

### 14.5 Deploy and approval (this is protected)
- That project deploys **Production from `main`** and Preview from `development` (`vercel.json`); its rules protect Production. The new route is additive and nothing else calls it, but a `main` deploy rebuilds the whole old app, so it needs the owner's explicit approval, as every Production change does.
- `AI_GATEWAY_API_KEY` exists for **Production only**. A Preview of the `development` branch would answer `AI_OFF` until the owner adds the Preview environment to that variable in the Vercel dashboard (editing the existing variable, no value shown). Testing therefore either uses that one dashboard step or waits for the approved Production deploy.
- No migration, no table, no change to the old app's screens or other routes.

### 14.6 Risks
- A free model can take longer than 60 s on a long answer: the step is retried later, and `maxTokens` stays capped as in the old code (2,200).
- The old project is on the Hobby plan; one function means a slow agent call shares the process with the old app's traffic. The old app has one user, so this is minor, and the BSS limits itself to one call at a time.
- The BSS depends on the old project staying up. Mitigation: the run waits and shows "AI is off", nothing else is affected.

### 14.7 Phases (final)
1. **Evidence** in the BSS (collectors, `research_sources`, AI data screen). No key, no Vercel.
2. **The agent route** in the `wealth` project with tests using a stubbed model; the BSS client, the `ai-agent` Connections row and Test button; one stored test step. Deploy after approval.
3. **The debate** (engine, checks, storage) and the Stock Advisor screen for one stock.
4. **All holdings, watchlist, schedule**, and the screening call for the 100-stock funnel (a second action on the same route).
5. Later: learning, agent tools.

### 14.8 Needed from the owner
1. Approval to start phase 1 (it touches only the BSS, BFF and UI).
2. Before phase 2 deploys: approval to merge the new route to `main` of the `wealth` project (or the Preview dashboard step in 14.5), and the Production address of that project.

## 15. The data path: REST in both directions (owner 2026-11-30; refines 14.1 to 14.3)

Owner: "for data it needs to connect the BSS via REST API, and the BSS connects the wealth project via REST API."
So the agent **pulls its data from the BSS** instead of being sent all of it. Section 14's "the BSS sends everything in the request" is replaced by this.

### 15.1 One step, five REST calls

```
1. BSS  ->  wealth /api/agent   POST {action: "step", runId, step, runToken}          (bearer: agent secret)
2. wealth ->  BSS  /advisor/agent/pack   POST {runToken}                              (token only)
3. BSS  ->  wealth              the pack: evidence, gate, asset type, earlier messages for this step
4. wealth    builds the prompt (old code), calls the model, checks the answer
5. wealth ->  BSS  (the answer to call 1)  {message, summary, keyEvidence, position or decision, model, usage}
   BSS checks it again and saves it in the database (section 13.4)
```
The data and the answers always pass through the BSS. The agent keeps nothing. The BFF is not in this path (it serves the screens only); this is service to service, like the existing `Internal*` endpoints of the BSS.

### 15.2 BSS to the agent (call 1)
- Address and secret from the `ai-agent` Connections row (address of the `wealth` project's Production deployment, secret encrypted, on or off, Test).
- The request is small: run id, step number and a run token. No evidence and no owner data travel in it.

### 15.3 The agent to the BSS (calls 2 and 3), new in the BSS
- One endpoint group `advisor/agent/…` in a new service-to-service controller, no user token, in the style of `InternalSettingsController` and `InternalUsageController` (they check a shared key header). First endpoint: `pack`. Later, if needed, small read-only endpoints for the agent tools of phase 6.
- **Run token:** made by the BSS for one run and one step, signed with a secret only the BSS holds, valid 5 minutes, accepted once. The agent only passes it back, so it can read the pack of that step and nothing else, and it cannot make tokens. Any wrong, expired or used token gets one generic 401.
- **What the pack holds:** ticker, company name, asset type, the evidence sources (with their verification status and age), the latest stored price, the gate result and the earlier messages of this run. **No quantities, values or account details.** The same pack content as in section 13.
- Rate limit per caller address with the existing limiter, no pack content in the logs, every call counted in API usage.
- The agent finds the BSS by a fixed Vercel variable (`WEALTH_BSS_URL`), never by an address sent in a request, so a stolen token or request cannot point it at another host.

### 15.4 Checked today (2026-11-30)
- The BSS is reachable from the internet over HTTPS at `wealth-karthi.duckdns.org` (Caddy on ports 80 and 443 forwards everything to the BSS on 8081). From the other server an unsigned call to a protected endpoint answers 401 and the health address answers 200. The BSS also answers on its public port 8081 over plain HTTP; the plan uses the HTTPS address only.
- Not yet checked: a call from a Vercel function itself (done in phase 2 with the `health` action, which also pings the BSS pack endpoint).

### 15.5 Failures
| Failure | What happens |
|---|---|
| Agent cannot reach the BSS (call 2 fails) | The agent answers `BSS_UNREACHABLE`; the BSS releases the step and retries later with a new token |
| Token expired or already used | Generic 401; the BSS makes a new token on the retry |
| The `wealth` project is down or the AI is off | As section 13.5: the run waits and shows "AI is off" |
| The domain or certificate fails (free DuckDNS name) | Same as above; nothing is lost. A fixed domain of the owner's own would be better and is a later option |

### 15.6 What this changes in the build
- **BSS** (phase 2): the token maker and checker, the `pack` endpoint, the agent client, the `ai-agent` row; still the only writer of the database.
- **`wealth` project** (phase 2): the `agent` route takes `{runId, step, runToken}`, calls the BSS `pack`, builds the prompt with the old functions, calls the model, returns the answer. Two new Vercel variables: `WEALTH_AGENT_KEY` and `WEALTH_BSS_URL`.
- **BFF and UI:** unchanged by this path; the Stock Advisor screens read the saved data as in 13.4a.
- **Later benefit:** the agent can fetch more data on its own (for example a second stock for comparison) through new read-only BSS endpoints, without the BSS having to guess what it needs.

## 16. What this affects (owner question 2026-11-30)

**Checked on 2026-11-30**
- The old `wealth` Vercel project (Production) uses the database `ep-solitary-queen`; the new stack (BSS) uses a different one, `ep-weathered-dream`. They are two databases.
- The old project's build is `validate-homepage` then `migrate-db`. On a Production (`main`) build `migrate-db` applies every file in `scripts/migrations/` that is not yet recorded in **its** database. That folder also holds the new stack's migrations (0055 to 0080). In our database 6 of those files are not recorded as applied (0054, 0061, 0062, 0075, 0077, 0079; the changes of some already exist, made by hand). The old database's applied list was not visible, so the number pending there is unknown.

**Affected**
1. **The old app and its database, if the agent route is merged to `main` of the `wealth` project.** A `main` deploy rebuilds the whole old app and runs those migrations on the old Production database (0054 adds audit columns and a trigger to every table). They are written as additive, but they are changes to a live database nobody asked for. A failed build leaves the old site on its previous deployment (it did once before).
2. **The free model quota.** The old Stock Advisor uses the same gateway key and the same free model (about 5 calls a minute). If its schedule still runs, both would compete; the plan's cutover note applies (turn the old schedule off when the new one starts).
3. **The BSS server** (1 GB memory): one extra worker and one small public endpoint. Low load, one agent call at a time. The endpoint accepts only a signed run token.

**Not affected:** money tables, balances, transactions, Gmail sync, SMS, the other screens. The new work writes only the advisor tables, which are empty today. The Stock Advisor menu row stays off until an admin switches it on. Phase 1 (evidence) touches neither the old project nor Vercel.

**Choice for the agent's home (decide before phase 2)**
- A. Merge the route to `main` of `wealth` as planned, after the owner has seen which migrations would run on the old database (the dry-run `node scripts/migrate-db.mjs --dry-run` against its own database, or the build log of a Preview). Reuses the old code and the existing key.
- B. **Recommended:** a separate small Vercel project (for example `wealth-agent`) with only the agent route and the few pure functions it needs copied from the old debate code (about 300 lines). No old database, no migrations, no old app rebuilt. It needs its own gateway key, created or shared in the Vercel dashboard.
- C. Keep `wealth`, but stop its build running migrations (change its build script). Changes how the old app deploys; not recommended.

## 17. Decision 2026-11-30: the wealth database is not changed (closes section 16)

Owner: "we are not going to change the wealth db."

- **No schema change anywhere:** no migration, table or column, in the new database or the old one. The advisor uses only tables that already exist.
- **The old `wealth` project is not touched:** no new route, no `main` merge, no rebuild, so its `migrate-db` never runs. Option A and C of section 16 are dropped.
- **The agent lives in a separate small Vercel project** (working name `wealth-agent`), option B: only the agent route and the pure prompt, check and gate functions copied from the old debate code (`rolePrompt`, `cioPrompt`, `parseModelEnvelope`, `validateSummary`, `extractiveSummary`, `gatedDecision`, `classifyAsset`, `DEBATE_SEQUENCE`). It has no database variable and no build step that migrates. The old code is read, never edited.
- **Key:** the old gateway key stays where it is, untouched. The new project gets its own AI Gateway key made in the Vercel dashboard by the owner (or a team-level shared variable). Variables of the new project: `AI_GATEWAY_API_KEY`, `WEALTH_AGENT_KEY`, `WEALTH_BSS_URL`.
- **Everything else in sections 13 and 15 stands:** the BSS asks the agent by REST, the agent pulls its pack from the BSS by REST with a run token, and the BSS saves the answer in our database.
- **Quota:** a new gateway key does not remove the shared free-model limit if the old Stock Advisor schedule still runs; that old schedule is turned off at cutover, by the owner, in the old app.
- **Data writes in our database** are limited to the empty advisor tables (runs, run jobs, messages, agent outputs, cases, reports, predictions, research sources, collection runs). No other table is written by this module.

## 18. The `ai-agent` project is created (2026-11-30)

- Vercel project **`ai-agent`** in the team `karthi-4a8f`, Production address `https://ai-agent-chi-ochre.vercel.app`. Local folder `C:\karthi\UAB\wealth-ai-agent` (its own git repository, committed locally, not pushed). No database, no build step, no dependency.
- **Keys:** `AI_GATEWAY_API_KEY` of the old `wealth` project cannot be copied (Vercel hides its value). It is not needed: the new project calls the AI Gateway with **its own Vercel sign-in token (OIDC)**, checked today: `health` with a one-call model check answered 200 on `nvidia/nemotron-3.5-lightning-free`. The old key stays untouched.
- Variables set (Production, stored as secrets): `WEALTH_AGENT_KEY` (new random secret; a copy is kept outside the repos in `~/.wealth-relay/agent-key.txt` for the BSS Connections row) and `WEALTH_BSS_URL` (`https://wealth-karthi.duckdns.org`).
- **Not copied from `wealth`:** `EXA_API_KEY`, `MASSIVE_API_KEY`, `FINCRUX_API_KEY`, `CRON_SECRET`, the session and access keys and every database variable. The v1 agent uses none of them (no web search, no Fincrux, no database), and copying a key the new project does not use only widens where it can leak. They can be added later one by one if a phase needs them.
- Built so far: `GET /api/health` (which settings are present, yes or no) and `POST /api/agent {action: "health"}` (bearer secret, constant-time check, one generic 401, optional one-call model check). The step action of section 15 is phase 2 and is not built.
- Reachable from the Oracle servers (checked from the BFF server); not reachable from the owner's PC (its network blocks it), so tests are run from a server.

## 19. The ai-agent project is complete; one correction to section 15 (2026-11-30)

**Correction.** Section 15.4 said the BSS is reachable from the internet. That was wrong: I had only tested from the other Oracle server, which is inside the same cloud network. A call from the new Vercel project timed out. The BSS server's firewall allows only SSH from outside (ports 80, 443 and 8081 are closed to the internet), and the tunnel service on it is not running. The BFF is public (plain HTTP on port 80), the BSS is not, which is why the screens reach the BSS only through the BFF.

**Decision made in the agent (no network change needed): push first.** The BSS sends the pack **inside its request** (`{action: "step", step, pack}`); it is the BSS that opens every connection, which already works. The pull mode of section 15 (the agent fetches the pack with the run token) is built and tested too, and will work only if the BSS is ever given a public address (opening the server's firewall is a networking change and needs the owner's approval; not planned).
The pack carries no owner figures, as before.

**What is finished in `ai-agent` (local repository `C:\karthi\UAB\wealth-ai-agent`, deployed to `https://ai-agent-chi-ochre.vercel.app`)**
- `POST /api/agent` with `health`, `step` and `selftest`; the failure codes and HTTP statuses of its README.
- The nine-step debate logic copied unchanged from the old app (prompts, answer parser, summary check, evidence gate); the pack validation; the removal of any owner figure; a CIO decision that is gated; no model call when the gate is closed.
- The gateway is reached with the deployment's own sign-in; no key was copied.
- 35 automated tests (stubbed model and BSS), all passing; logs hold metadata only.
- Live, on the real free model, with a made-up company: Bull (step 0), Bear (step 1) and CIO (step 8) each answered in about 5 seconds with a valid, checked answer.

**What remains (not in `ai-agent`)**
- The BSS side: the client for this agent, the `ai-agent` Connections row (address and the secret in `~/.wealth-relay/agent-key.txt`), the pack builder, the step engine and storage (sections 13 and 14).
- The evidence collectors and the screens (phase 1 and 3).
- A real test with a pack built from stored evidence: the live checks so far use the fictional sample.

## 20. Mapping the advisor to the stocks in Investments (owner 2026-11-30)

Owner: "it needs to be mapped against the stock from Investments."

**What the database has (checked 2026-11-30)**
- `wealth_instruments` is global, not per user. A stock is unique by `(asset_class, symbol)`; all 16 holdings are `indian_equity` on NSE with upper-case symbols (letters and digits only).
- `wealth_holdings` links an account to an instrument, key `(account_id, instrument_id)`, with `status` (active or closed). The user comes from the account (`wealth_accounts.user_id`). Today: 16 active holdings, 16 instruments, 1 user, no instrument held in two accounts.
- The advisor tables carry `user_id` and a text `ticker`; **none has an instrument id**. No schema change is allowed, so the link is by value.

**The mapping rule (no schema change)**
- **Key:** `run.ticker` = `instrument.symbol` (upper case, `asset_class = 'indian_equity'`), and the stock must be in the same user's holdings: `holding.account_id -> account.user_id = run.user_id`.
- **Universe of a run:** the user's active holdings, found by `wealth_holdings` (status active) joined to the instrument and the account. A ticker that is not an active holding of that user is refused unless it is on that user's watchlist (`selected_tickers`, section 10). A watchlist stock has no instrument, so it maps by ticker only and takes its price from the price collector.
- **Run identity:** `run_key` is built from the ticker and the day (`<ticker>:<date>`), so the same stock on the same day is the same run (the existing unique `(user_id, run_key)`); `ticker` and `stock_name` are copied into the run when it starts, so history survives if the holding is later sold or renamed.
- **Everything else hangs on the run:** messages, agent outputs, cases, report, prediction and evidence carry `run_id` (and `ticker`), so they map to the stock through the run.
- **Evidence refs:** `research_sources` rows are stored by `ticker` and `url` and shared by all runs of that stock; a run points at them through the evidence refs of its messages.

**What the screens show from the mapping**
- **Stock Advisor:** the list is the user's active holdings (and watchlist), each with its latest completed run: decision, confidence, date, and "evidence missing" when the gate was closed. Opening a stock shows its runs.
- **Investments (read only):** each holding can show "Advisor: HOLD, 30 Nov" and a link to its report. It is one extra read of the latest report per holding; Investments data and totals are not changed.
- A stock sold since a run keeps its history, shown as "no longer held".

**Facts the mapping must handle**
1. **Names:** `wealth_instruments.name` holds only the symbol (for example `HAL`), not the company name. The prompts and the NSE announcement match need the registered name ("Hindustan Aeronautics Limited"). It comes from NSE's own symbol list during evidence collection and goes into the pack. The instruments table is **not** edited.
2. **ETFs:** TATAGOLD and TATSILV are `indian_equity` in instruments. The advisor's asset type (`gold_etf`, `silver_etf`) comes from the ticker sets and the name (the old classification) and is saved in `run.asset_type`.
3. **Other asset classes** (mutual funds, US equities, and so on) are out of scope for now, as in the architecture notes: Indian shares and ETFs only.
4. **One user today, several later:** every read and write filters by the user, so another user's holdings never appear in a run or a screen.

## 21. Evidence phase built (2026-11-30)

Built in the BSS and shown in Connections > Common > Stock evidence (one **Collect evidence** button, admin, common to every user, no schema change):
- **Statements:** NSE-filed XBRL, `verified` (section 20 notes, built earlier).
- **Announcements and news:** NSE per-stock `corporate-announcements` API, 90 days first then only new days; routine categories dropped; `corporate_announcement` or `news`, all `unverified`. Plan: `2026-11-30-stock-advisor-announcements-plan.md`.
- **Technical figures:** SMA20/50/200, RSI14, MACD from the stored Angel One daily closes (at least 50, newest under 7 days old), one `technical_indicator` row per stock refreshed on every collection, `verified`, publisher "Angel One / Wealth".
- **Evidence pack and gate** (`StockAdvisorPackServiceImple`): freshness 36 h for price and technicals (by retrieval time), 14 days news, 45 days announcements, 400 days statements (by published time); required for a share: price, statement, technicals; an ETF needs seven types nobody collects, so it stays DATA REQUIRED. The pack has no owner figures. The gate per stock is on the screen.
- **Still open:** sector and company description source; the ETF rule; the pack endpoint with run tokens, the agent client, the debate engine and the Stock Advisor screens (section 14.7 phases 2 and 3).

## 22. The BSS to agent link (2026-11-30)

Built in the BSS: `AiAgentClient` (health, step with the pack pushed in the request, selftest; bearer secret; failures keep the agent's code and wait time; every call counted as `ai-agent` usage) and Test connection for the provider `ai-agent`. Checked from the BSS server itself: the agent answers health in about 1 s, a wrong secret gets 401. The run-token pull path of section 15 is not built in the BSS (the BSS is not reachable from Vercel).
To switch it on the admin adds the provider **ai-agent** under Connections: address `https://ai-agent-chi-ochre.vercel.app`, key = the contents of `~/.wealth-relay/agent-key.txt`. Still to build: the step engine (nine steps, pacing, retries, storage), the Stock Advisor screens.

## 23. Decision 2026-11-30: the agent reads and writes the database itself (supersedes sections 15 and 22 where they differ)

Owner: "only the ai-agent is called from the BSS, but the data is fetched directly by the ai-agent from the database", and "same db as the BSS".
- **BSS:** only calls the agent (start or advance a run). It no longer sends a pack. The BSS pack builder (`StockAdvisorPackServiceImple`) stays for the Stock evidence screen's gate column.
- **Agent:** connects to the BSS database (Neon endpoint `ep-weathered-dream`, integration `neon-purple-fountain`, variable `DB_AI_URL_DATABASE_URL`) with the BSS login (`neondb_owner`; a limited role was offered and not chosen). It builds the pack itself (`lib/evidence.js`, same rules as the Java gate; checked live: HAL, IRCTC and TATAGOLD give the expected gate) and will run the nine steps and save into the existing advisor tables (`runs` has the resume state: `next_step`, `progress_json`, `last_error`; `messages`, `agent_outputs`, `bull_bear_cases`, `reports`, `predictions`, `run_jobs`).
- **Not used:** `neon-citrine-diamond` (empty Neon) and the MongoDB integration.
- **Still to build:** the run engine in the agent (create run, advance one step per call within 60 s, pacing, retries, saving), the BSS trigger and the Stock Advisor screens.

## 24. The run engine is built in the agent (2026-11-30)

`ai-agent` (local repo `C:\karthi\UAB\wealth-ai-agent`, deployed) now has three actions besides health, pack and dbcheck:
- **`run` {userId, ticker, idempotencyKey?}:** checks the stock is an active holding of that user (holdings -> accounts), creates the run (`<TICKER>:<IST day>` unless a key is given) and its job; a failed or partly done run is put back in the queue.
- **`advance` {runId}:** one step per call. Reads the pack from the database at step 0 and keeps it in `runs.progress_json`, runs the step, and saves message, agent output, the Bull or Bear case at steps 6 and 7, and at the CIO step the report and the completed run. A closed gate saves the DATA REQUIRED result with no model call. One free-model call at a time across runs (13 s apart, read from `agent_outputs`); a rate limit waits without using an attempt; other failures retry three times with growing pauses, then the run is failed or partly done. A stopped run resumes from the saved step; messages are unique per run and step.
- **`status` {runId}:** run, job and saved step summaries.
Verified against the real database inside a transaction that was rolled back (nothing left behind): closed gate for HAL gives DATA REQUIRED with no model call; with technical figures added, nine steps, nine agent outputs, two cases, one report and a completed run. 61 agent tests pass.
**Not built, needs an owner decision:** the prediction row. `predictions.horizon_days` is required and no document gives a value, so nothing is saved there yet.
**Still to build:** the BSS trigger and timer (call `run`, then `advance` every `retryAfterMs` until completed), the BFF routes, and the Stock Advisor screens that read the advisor tables.

## 25. The Stock Advisor screen and the BSS trigger are built (2026-11-30)

- **BSS** (`StockAdvisorServiceImple`, routes `advisor/stocks/list|run|detail`, admin only, the caller's own holdings and runs): `run` asks the agent to start the run (provider `ai-agent` from Connections: address, encrypted key, on) and then advances it in a background thread, calling the agent's `advance` again after the wait it asks for until the run is completed, failed or partly done (repeated trouble reaching the agent, or 30 minutes, ends one pass; a press on Run continues from the saved step). One run at a time. `list` and `detail` read the advisor tables directly (latest run per held stock, report decision and summary, the saved messages with the readable text out of the saved JSON).
- **BFF:** the same three routes. **UI:** `/investments/stock-advisor` (link under the Investments overview): your stocks, Run / Run again / Continue, progress "step n of 9", decision, summary, and the debate with each message, its stand, its summary and the full argument; both lists refresh by themselves while a run is going.
- **Not built:** the prediction row (needs the horizon in days), a daily schedule and "run all holdings" (plan phase 3), the Connections row for `ai-agent` (the admin adds it by hand).
