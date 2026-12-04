# AI agent: next update plan (2026-12-01)

Owner request: "make plan for next ai agent update that help full for wealth ui, bff, bss". This is a plan only; nothing is built until approved.
It follows `2026-11-29-stock-advisor-plan.md` and what was built on 2026-12-01 (27-step debate, web research, 3-hourly news job).

## 1. Where the agent stands today (checked 2026-12-01)

| Part | State |
|---|---|
| Debate | 27 steps in 14 rounds: opening, web research, three exchanges of cross-examination, rebuttal and web fact-check, evidence challenge, final position, CIO. Live. Two real debates finished today: HAL (HOLD, confidence 72, 100 headlines read, 13.8 minutes) and IRCTC (SELL, confidence 85, 88 headlines, 13.2 minutes). A third (ONGC) is stopped at step 5. |
| News research job | Every 3 hours, Google News headlines for every held stock, saved as unverified `web_news` evidence. Live. Its on/off and interval are in Settings > Environment > Jobs (`wealth_settings`, key `job_research`). |
| Statement reading | Agent action `extract_statement`: used only when the normal reader finds no rows. Live. |
| Model | One free model (`nvidia/nemotron-3.5-lightning-free`) through the Vercel AI Gateway, one call every 13 seconds. No second model. |
| Data in the database | 51 runs, 308 debate messages, 388 shared evidence rows, 8,907 daily prices for 16 stocks (2025-10-07 to today). Predictions: 0. Evaluations: 0. |

## 2. What is weak today (each one checked, not guessed)

1. **A BSS restart stops a debate and nothing continues it.** The debate is driven from the memory of the BSS. Today a push by another session restarted the BSS and the ONGC debate stopped at step 5 of 27. It stays there until someone presses Run. Every BSS push does this.
2. **One model, no fallback.** When the AI Gateway had trouble on 2026-11-30 (ITC, IREDA, LT, RECLTD), runs failed and had to be continued by hand.
3. **Nothing measures if the calls are right.** The tables `wealth_stock_advisor_predictions` and `wealth_stock_advisor_evaluations` exist and are empty. The old HAL and IRCTC runs were all DATA REQUIRED, so today's two results have nothing older to be compared with.
4. **The long debate may repeat itself.** In the HAL debate the Bull moved from BUY to HOLD at step 4 and the Bear from SELL to HOLD at step 7. From there to the end (18 more steps) both said HOLD every time. This is a sign, not proof: a side can keep its position and still bring a new fact.
5. **The free model's answer is often not clean.** In 4 of 27 steps (HAL) and 6 of 27 (IRCTC) the answer could not be read as asked, and in 2 and 5 of them the summary had to be built by code from the text.
6. **The screen shows less than the agent saves.** The debate is one flat list of 27 messages. Research steps show headlines as plain text with no links. The stored headlines (`web_news`) are on no screen. `AdvisorMessageDto` has no field for sources or evidence.
7. **Many stocks get no debate.** Of 50 stored reports, 23 had the evidence gate closed (no debate at all). Gold and silver funds can never pass: there is no source for their required evidence, and the news search finds nothing for them.
8. **Debates run only by hand** (except for a newly added stock). One stock took 13 to 14 minutes today, so all 16 would take about 3.5 hours.
9. **Housekeeping.** The agent code has no GitHub copy (local git only). The agent logs into the database as the owner. Old headlines are never deleted. The BSS evidence screen treats `web_news` as fresh for 45 days, the agent for 14. A changed research interval waits for the old wait to end.

## 3. The plan, in five parts

### Part A: debates that always finish

| Layer | Change |
|---|---|
| BSS | On the existing one-minute tick (`StockEvidenceJobServiceImple.runDue`), find runs that are `queued` or `running` but that this BSS is not driving, and continue them one at a time with the same driver (`StockAdvisorServiceImple.drive`). One new read in `IfWealthAdvisorDao` on the existing tables. A Redis lock so two instances never drive the same run. |
| Agent | A list of models in order. When the first one keeps answering "busy" or fails, the step is tried on the next. The speaker label uses the real model name (today the text "Nemotron Free" is fixed in `lib/run.js`). |
| BFF, UI | Nothing. The row already shows "Continue" and the model name. |
| Database | Nothing. |

Done when: the BSS is restarted in the middle of a debate and the debate finishes with no press; with the first model switched off in a test, a step is answered by the second.

Two more agent changes belong here, both from today's two real debates:

- **Cleaner answers.** A step whose answer cannot be read is asked once more with a shorter, stricter request before code builds the summary. Target: under 1 unreadable step in 27.
- **Stop when both sides agree** (your decision 8). First I read the HAL and IRCTC debates in full to see whether the last two exchanges brought new facts or only repeated. If they repeated: when Bull and Bear hold the same position through one whole exchange, the remaining exchanges are skipped and the debate goes to the evidence challenge, the final positions and the CIO. For HAL that would have saved about half of the 13.8 minutes.

### Part B: see what the AI read

| Layer | Change |
|---|---|
| common | `AdvisorMessageDto` gets the sources of a message (title, publisher, date, link) and its evidence list. `AdvisorRunDto` gets the CIO fields that are already saved: confidence, main reason, biggest risk, missing evidence, what would change the decision. |
| BSS | `StockAdvisorServiceImple.message()` fills them from the saved message `metadata` and `report_json`. The Stock evidence list adds the headline count and the newest headline per stock. The Java pack uses 14 days for `web_news`, same as the agent. |
| BFF | Passes the new fields (same routes). |
| UI | Debate view grouped by round, with the CIO verdict on top and a line showing how each side moved (for example Bull: BUY, BUY, HOLD). Research steps show their headlines as links that open in a new tab. Stock evidence gets a News column. |
| Database | Nothing. |

Done when: a finished debate can be read round by round, and every headline the agents used can be opened from the screen.

### Part C: measure accuracy

The tables already fit: a prediction holds `action`, `as_of`, `reference_price`, `horizon_days`, `benchmark`; an evaluation holds the later price, the returns and an `outcome` (outperformed, underperformed, in line, invalid).

| Layer | Change |
|---|---|
| Agent | At the CIO step, in the same transaction as the report, save one prediction per horizon: the decision, the day, the latest stored close as reference price. DATA REQUIRED saves none. |
| BSS | A daily step after the evidence job: for every prediction whose horizon has ended, read the stored close of that day, work out the return, write the evaluation. A scorecard read: calls judged, share right, by decision and by debate length (9, 15 or 27 steps, from `total_steps`). |
| BFF | One route for the scorecard. |
| UI | A scorecard on Stock Advisor, and each stock's past calls with what happened after. |
| Database | No new table or column. |

Needs your decisions 2 and 3 below. The first real numbers come only after the first horizon has passed. A quick check that needs no build can be done now: run the 27-step debate on three stocks whose old 9-step run was a real debate (a HOLD or SELL result, not DATA REQUIRED) and compare the two side by side.

### Part D: more stocks get a real debate

| Step | Change |
|---|---|
| D1 Ready list | Stock Advisor shows, before Run is pressed, which stocks will debate today and what each of the others is missing (BSS read + UI; the reasons are already worked out by the gate). |
| D2 Funds | Needs research first, no build yet: a tested source for expense ratio, tracking error, NAV against price and liquidity of the gold and silver funds. The news search uses the fund's full name, not its symbol. |
| D3 Automatic debates | After the daily evidence job, debate only the stocks with something new since their last debate (a new statement, a new announcement, a price move over a set percent, or a last debate older than a set number of days), one at a time, with a daily limit. Needs Part A first. Its on/off and limits go in Settings > Environment as one more `wealth_settings` key, which needs a small migration like 0090. |

### Part E: housekeeping and safety

| Step | Change |
|---|---|
| E1 | A private GitHub repository for the agent code, pushed through the relay. |
| E2 | A database login for the agent that can only read instruments, holdings and prices and write the advisor tables. This is a database change (a role and its rights) plus one Vercel setting. |
| E3 | The research job deletes `web_news` rows older than 60 days (shared rows of that type only). |
| E4 | A changed research interval is used at once (the job keeps the time of the next run, not a lock for the old interval). |

## 4. Order and size

| Order | Part | Layers | Database | Size |
|---|---|---|---|---|
| 1 | A: debates always finish | BSS, agent | none | medium |
| 2 | B: see what the AI read | common, BSS, BFF, UI | none | medium |
| 3 | C: measure accuracy | agent, BSS, BFF, UI | none | large |
| 4 | E: housekeeping | agent, BSS | E2 only | small |
| 5 | D: more stocks, automatic debates | BSS, BFF, UI, agent | D3: one settings key | medium |

A is first because today any push by any session can kill a running debate. B makes the 27-step debate readable. C answers "how accurate is it". D3 waits for A, because automatic debates must survive restarts.

## 5. Decisions needed from you

1. **Second model.** Only free models, or may a paid one be used when the free one fails? Suggested: a second free model first; a paid one only if runs still fail.
2. **Horizon.** After how many days is a call judged? Suggested: 30 and 90 days (two predictions per decision).
3. **What "right" means.** No index price is stored today (the 16 instruments are all shares), so there is nothing to compare against yet. Suggested first version: judge on the stock's own return, with BUY right above +2 %, SELL right below -2 %, HOLD right in between. Comparing with NIFTY 50 can follow once an index price source is added.
4. **Automatic debates.** Yes or no; if yes, how many a day. Suggested: yes, at most 6 a day, only stocks with something new.
5. **GitHub copy of the agent code.** Suggested: yes, private.
6. **Narrower database login for the agent.** Suggested: yes.
7. **Funds.** Is the research for gold and silver fund evidence worth doing now, or later?
8. **Stop when both sides agree.** If my reading of the HAL and IRCTC debates shows the last exchanges only repeat, may the debate end early when both sides hold the same position? Suggested: yes. You asked for more rounds for accuracy, so I will not shorten anything without your yes.

## 6. What stays as it is

- No amount, quantity or balance of the owner goes to the model.
- Web headlines stay unverified: leads only, never open the evidence gate, never alone justify BUY or SELL.
- No new table. The only database changes in this plan are the agent login (E2) and one settings key (D3); each is applied only after you say so, with a snapshot first.
- The BSS only calls the agent; the agent reads evidence and saves results itself.

## 7. How each part is tested

Each part keeps the current pattern: agent tests with `node --test` (86 today), BSS and BFF unit tests for every changed class, a type check of the UI, then one live check from the BFF server because this PC cannot reach the internet. Part A is also tested by restarting the BSS during a real debate. Nothing is called done on tests alone: each part ends with one real run seen on the screen.

## 8. Where the code is

| Layer | Files |
|---|---|
| Agent (`wealth-ai-agent`) | `lib/debate.js` (sequence, prompts), `lib/step.js` (one step), `lib/run.js` (run engine), `lib/research.js` (news job), `lib/web.js` (Google News), `lib/model.js` (gateway call), `lib/evidence.js` (pack and gate) |
| BSS | `StockAdvisorServiceImple`, `StockEvidenceJobServiceImple`, `StockAdvisorPackServiceImple`, `AiAgentClient`, `ResearchJobSettings`, `IfWealthAdvisorDao` |
| BFF | `EnvironmentController`, the advisor controller and `WealthFeignClient` |
| UI | `StockAdvisor.tsx`, `EvidencePanel.tsx`, `ResearchJobSettingsCard.tsx`, `lib/types.ts`, `lib/constants.ts` |
