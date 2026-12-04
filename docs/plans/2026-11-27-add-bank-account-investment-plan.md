# Admin: add a bank, add accounts and investments (plan, draft)

Owner request, 2026-11-27: "for admin add bank, in that add account or some investment are online gold, these are not demat, still invest, like that design".
Status: **step 1 built locally 2026-11-27 on the plan's defaults** (admin only; a bank exists with its first account, no migration; build before Transactions): ACC-04 `accounts/create` in BSS, BFF and UI. On the Banks screen an admin sees "Add bank" and, inside each bank, "Add account"; on Investments, "Add investment" (demat, funds, digital gold and silver, US brokerage). Fixed-deposit terms are accepted. Step 2 built locally the same day on the owner's answers: ACC-05 `accounts/fd-terms/update` and ACC-06 `accounts/balances/record` (a fixed deposit's value is its recorded balance plus editable terms, as in the old app), INV-07 `investments/holdings/save` (a holding added or corrected by hand with a manual price; the old app only corrected existing holdings), and the Angel One cash from `getRMS` (`availablecash`, an estimate that may include margin) kept as a reported balance of the demat account and shown on Investments, not in net worth. A holdings-valued account is now valued only by its holdings. Not built: a daily price update for manual holdings, and removing a holding. Nothing pushed.

## 1. What exists today (checked read-only on Neon, 2026-11-27)

- A "bank" is only the `bank_name` text on an account (`wealth_accounts`); there is no bank table. The only account is Angel One (demat).
- `wealth_account_subtypes` already has the types you describe:
  - **Bank:** `savings`, `current` (CASA), `fixed_deposit` and `provident_fund` (INVESTMENT, valued by balance), `credit_card`, `credit_line`, `loan` (LIABILITY).
  - **Investments valued by holdings (quantity x price), like the demat:** `demat_equity`, `mutual_fund`, `us_brokerage`, `digital_gold`, `digital_silver`.
- Today's Banks screen (changed in this session): an account whose subtype is valued by holdings is not listed as a bank, so the demat, mutual funds, US brokerage and **online gold and silver** all stay off Banks and show on Investments. Fixed deposits and provident fund stay with their bank. Credit cards and loans are liabilities under their bank.
- No screen or API adds an account yet. The old API did (`createAccount`, owner only): institution, name, type, masked number, currency (INR or USD), fixed-deposit terms only for a fixed deposit; a duplicate institution + type + name is refused. Holdings of an investment account are added or corrected by the old `PUT /api/holdings` (owner only, with evidence).

## 2. Proposed design

**Screen (admin only), under Settings like Connections:** "Banks and accounts".
1. A list of institutions with their accounts, split in two groups: **Banks** (CASA, fixed deposit, provident fund, cards, loans) and **Investments** (demat, mutual funds, digital gold and silver, US brokerage).
2. **Add bank** = a name (the institution). It is saved with its first account, because the data has no bank table; a bank with no account is not stored (an empty bank would need a new table: see questions).
3. **Add account** inside a bank: pick the type, name, masked number, currency; for a fixed deposit the terms (principal, booked on, maturity, payout, compounding).
4. **Add investment** inside an institution (for example an online gold platform): same form with the investment types. An investment account is valued by its holdings, so after creating it you add its holdings (name or metal, quantity in grams or units, invested value, as of date).
5. Investments appear on the Investments screen (grouped by asset class as now); banks on Banks.

**APIs (from the API list, admin only, each write through `setActor`):**
- ACC-04 `accounts/create` (old `createAccount`), ACC-05 `accounts/fd-terms/update` (old `setFdTerms`).
- INV-02 `investments/holdings/update` (old `PUT /api/holdings`) for the quantities of an investment account. A new holding of a metal or fund needs an instrument row (symbol, name, unit, price source); the old app creates instruments through its upload and price jobs. I will read that code before planning the instrument part.
- Reads reuse `accounts/list` and `accounts/subtypes`.

## 3. Questions for the owner

1. Admin only, or any signed-in user for their own accounts? (The old API was owner only; "for admin" in your message suggests admin only.)
2. Should a bank be stored before it has an account (needs a new `wealth_banks` table: migration and your approval), or only appear once its first account exists (no migration)? Default: only with its first account.
3. For online gold and silver: do you enter the grams yourself (manual quantity), or should a job fetch the price daily? Default: manual quantity plus the existing price jobs where a price source exists.
4. Order: this module sits before Transactions in your list. Build it first, then Transactions? Default: yes, after the People phase decision.
