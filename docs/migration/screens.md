# Screens and the APIs they use

For each screen: what it calls when it opens, what each action calls, and which APIs are shared. IDs refer to [api-list.md](api-list.md).
The old calls come from `app.js`, `offers.js` and `interest.js` (every `/api/...` call mapped to the function that makes it).

## 1. What changes from the old app

**Old:** one large `GET /api/dashboard` (with `/api/planned-bills`) is loaded once and feeds Overview, Bank Balances, Investments, Interest, Alerts,
Subscriptions, Records and part of Transactions.

**New:** each screen calls the list API of its own module; `dashboard/view` (DSH-01) serves Overview only. Reasons:
- No duplicate data: each fact comes from one API, so two screens cannot show two versions of the same balance.
- Index friendly: each list is one small query on its own table, filtered by `user_id` and served by an index (see [db-review.md](db-review.md)),
  instead of every query on every screen load.
- A write clears only the caches of the module that changed.

**Shared data in the UI:** the one data hook keeps the result of a shared API (for example `accounts/list`) for the session and reloads it after a
write that changes it, so a second screen does not fetch it again.

## 2. Screen by screen

### Shell (every signed-in screen)

| When | Calls |
|---|---|
| App opens | CUS-03 `me` (user, role, menus) |
| Sign out | CUS-04 `logout` |
| Sign out everywhere | CUS-05 `logout-all` |
| Notifications badge (old `notifRefresh`) | PPL-01 `people/list` (open "I've paid" requests and comments) |

### Sign in, register

| When | Calls |
|---|---|
| Sign in | CUS-01 `login` |
| Register | CUS-02 `register` |
| Check health | SYS-01 `health` |

### Settings (admin)

| When | Calls |
|---|---|
| Open | ADM-01 `roles/list` |
| Save a role's menus | ADM-02 `roles/update-menus` |
| Reset a password | CUS-06 `password/reset` |

### Records (admin)

| When | Calls |
|---|---|
| Open, search, type chips | ADM-03 `records/list` (filters in the request, not in the browser) |

### Bank Balances and account details

| When | Calls |
|---|---|
| Open | ACC-01 `accounts/list` |
| Open an account | ACC-02 `accounts/detail` |
| Account splits on the detail | ACC-07 `splits/list` |
| Linked Angel One account (old `loadBankDetail`) | INV-05 `angel/view` (admin only) |

No screen in the old app adds an account, sets FD terms, records a balance or moves money in a split: ACC-04, ACC-05, ACC-06, ACC-08 and ACC-09 are
called by agents, scripts and the Upload sheet. Screens for them are new; the owner decides whether they are wanted (plan §7).

### Overview

| When | Calls |
|---|---|
| Open | DSH-01 `dashboard/view` (net worth, bank totals, investments value, spending this month and by category, interest, alert counts, rewards value) |
| Alert banner | counts come in DSH-01; tapping opens Alerts or Transactions |
| Spend cards, charts | data in DSH-01 |

### Transactions

| When | Calls |
|---|---|
| Open | TXN-04 `review/list`, TXN-01 `transactions/list` (first page), ACC-01 `accounts/list` (filter and form) |
| Load more | TXN-01 with the next cursor |
| Search, kind, account, dates | TXN-01 with filters (done by the query, not in the browser) |
| Add entry | TXN-02 `create`; then offer to split: PPL-06 `splits/create` |
| Delete | TXN-03 `delete` |
| Accept, Apply offers, Dismiss | TXN-05, TXN-06, TXN-07 |

Assign accounts and duplicates (TXN-08 to TXN-10) have no screen in the old app; they are agent calls.

### Investments

| When | Calls |
|---|---|
| Open | INV-01 `holdings/list` |

Holdings, prices and FDs are written by agents and the Upload sheet (INV-02 to INV-04); the old app has no form for them.

### Angel One (admin)

| When | Calls |
|---|---|
| Open, Refresh | INV-05 `angel/view` |

### Interest

| When | Calls |
|---|---|
| Open | INT-01 `interest/view`, QLT-01 `quality/list` for interest issues (old `loadInterestSources`, admin part only) |
| Set up an account | ACC-01 `accounts/list`, INT-03 `interest/accounts/update` |
| Refresh | INT-01 |

### Alerts

| When | Calls |
|---|---|
| Open | OBL-02 `bills/list` |
| Paid | OBL-03 `bills/update-status` |

### Active Subscriptions & Mandates

| When | Calls |
|---|---|
| Open | OBL-02 `bills/list`, OBL-01 `obligations/list` |

### Rewards

| When | Calls |
|---|---|
| Open | RWD-01 `rewards/view`, RWD-09 `earnings/list` |
| Record a balance | RWD-02 `balances/record` |
| Add a program or set its rate | RWD-04 `programs/save` |
| Detail of a cashback payment (old `rewardRowDetail`) | TXN-04 `review/list` |

### Account offers

| When | Calls |
|---|---|
| Open | RWD-05 `offers/list`, RWD-09 `earnings/list`, ACC-01 `accounts/list` |
| Add or edit an offer | RWD-06 `offers/save`; new program from the offer form: RWD-04 |
| Undo use | RWD-07 |
| Remove | RWD-08 |
| Mark received, reopen, change account, cancel | RWD-10 to RWD-13 |
| Accept a payment with offers (old `ofAcceptMessage`) | TXN-05 |

### Money lent & splits

| When | Calls |
|---|---|
| Open | PPL-01 `people/list` |
| Add or edit a person | PPL-02 |
| Link transfers, add an amount | PPL-03 |
| Move an entry, note on an entry | PPL-04, PPL-05 |
| Split a bill, cancel a split, share paid | PPL-06, PPL-07, PPL-08 |
| Write off, undo, remove | PPL-09 |
| Other name, merge | PPL-10, PPL-11 |
| Share link | PPL-12 |
| Accept or decline "I've paid" | ACC-01 (account to credit), PPL-13 |
| Close into one amount | PPL-14 |
| Reply to a comment | PPL-15 |

### Public lend page (`/l/[token]`)

| When | Calls |
|---|---|
| Open | PPL-16 `public/view` |
| "I've paid" | PPL-17 `public/paid` |

### Upload

| When | Calls |
|---|---|
| Open | UPL-01 `uploads/list`, ACC-01 `accounts/list`, ACC-03 `accounts/subtypes` (sheet validation) |
| Save sheets | UPL-03 |
| Read a screenshot or PDF | UPL-04 |
| Take back a failed one | UPL-02 |

### Data quality (admin)

| When | Calls |
|---|---|
| Open | QLT-01 `quality/list`, QLT-05 `quality/reconcile` |
| Accept an issue | QLT-02 |
| Reject or change a price | QLT-03, QLT-04 |

### Scheduled jobs (admin)

| When | Calls |
|---|---|
| Open | JOB-01 `jobs/list`, ADV-11 `schedule/view`, ADV-03 `settings/view` |
| Save a job | JOB-02 |
| Run now | JOB-03; Stock Advisor schedule: ADV-13 |

The old screen also calls `jobs/worker` from the browser to push the queue (`pumpJobQueue`). In the new stack the worker is a BSS job (JOB-04),
so the browser never runs queue work.

### Stock Advisor (admin)

| When | Calls |
|---|---|
| Open, pick a run, tabs | ADV-01 `reports/list`, ADV-03 `settings/view` |
| Start, resume, follow a debate | ADV-06, ADV-09, ADV-07, ADV-08 |
| Save settings | ADV-04 |
| Schedule | ADV-11, ADV-12, ADV-13 |
| Free-model pilot | ADV-05 |

### AI data (admin)

| When | Calls |
|---|---|
| Open, filter | ADV-15 `ai-data/list` |

### API usage (admin)

| When | Calls |
|---|---|
| Open | ADV-16 `api-usage/list`, JOB-01 `jobs/list` |

### Provider Health (admin)

| When | Calls |
|---|---|
| Open | ADV-17 `providers/status`, ADV-22 `fincrux/list` |
| Edit a provider key | ADV-19, ADV-20, ADV-21 |
| Fincrux keys | ADV-23, ADV-24, ADV-25 |
| Research test | ADV-18 |

### More (phone)

No call. Lists the screens of the user's menus (from CUS-03).

## 3. Reuse: APIs used by more than one screen

Build these once, with their DTO in one place; every listed screen uses the same call.

| API | Screens |
|---|---|
| CUS-03 `me` | every screen (shell, menus, admin check) |
| ACC-01 `accounts/list` | Bank Balances, Transactions, Interest, Account offers, Money lent & splits, Upload |
| TXN-04 `review/list` | Transactions, Rewards |
| TXN-05 `review/accept` | Transactions, Account offers |
| RWD-04 `programs/save` | Rewards, Account offers |
| RWD-09 `earnings/list` | Rewards, Account offers |
| PPL-01 `people/list` | Money lent & splits, shell badge |
| PPL-06 `splits/create` | Money lent & splits, Transactions (after Add entry) |
| OBL-02 `bills/list` | Alerts, Subscriptions |
| QLT-01 `quality/list` | Data quality, Interest (admin part) |
| JOB-01 `jobs/list` | Scheduled jobs, API usage |
| ADV-03 `settings/view` | Stock Advisor, Scheduled jobs |
| ADV-11 `schedule/view` | Stock Advisor, Scheduled jobs |
| INV-05 `angel/view` | Angel One, account details |

**Old responses that carried another module's data, and the reuse that replaces it:** `GET /api/account-offers` and `GET /api/uploads` both
returned the user's accounts; in the new stack they do not, and the screen calls ACC-01. `GET /api/dashboard` returned everything; in the new stack it
returns Overview's summary only.

## 4. APIs with no screen

Called by agents, scripts, the Upload sheet or the BSS scheduler only: ACC-04, ACC-05, ACC-06, ACC-08, ACC-09, TXN-08, TXN-09, TXN-10, INV-02,
INV-03, INV-04, INT-02, RWD-03, UPL-05, UPL-06, ADV-02, and the system jobs INV-06, INT-04, JOB-04, ADV-10, ADV-14.
