# Bonds: terms, payout calendar and lookup by ISIN (plan, 2026-12-09)

Request (owner, 2026-12-09): "in investment bonds i need structure how bond store in table", "find how bond structure should be",
"when i add bond can it fetch correct data and put ... it need to find date of payout and how much", "imple plan add".

## What exists before this work
- A bond is one row each in `wealth_instruments` (asset class `bond`, migration 0117), `wealth_holdings` and `wealth_instrument_prices`,
  inside an account of type `bond`. Nothing holds its coupon, maturity or payouts.
- The owner's one bond: B.N. Agritech Limited, 1 bond bought for Rs 9,700.01, stored without ISIN.
  Public listings give ISIN INE00XL07015, face value Rs 10,000, coupon 9.75% paid quarterly, maturity 2028-11-27, senior secured,
  rating Acuité A. 10,000 x 9.75% x 92 / 365 = 245.75, the quarterly payout INDmoney shows. A second series INE00XL07023 exists:
  the owner confirms which one.

## Structure (migration 0119)
- `wealth_bond_terms`, one row per bond instrument: issuer, face value, coupon rate (a fraction), coupon type, payout frequency
  (the Interest page's words), day count, issue and maturity dates, repayment (at maturity or in parts), secured, seniority,
  rating and agency, the links the terms were read from, when the owner confirmed them.
- `wealth_holdings.bought_on`: the day the holding was bought (any asset class; filled for bonds).
- `wealth_bond_payouts`, one row per payout date of a holding: due date, kind (interest or principal), expected amount, status
  (expected, received, missed), what arrived, tax deducted, the day it arrived and the transaction it matches.
- `wealth_connections` gets a row for the provider `exa` (address only, no key): the owner pastes the key in Settings > Connections.

## How a payout calendar is worked out
- Dates step back from the maturity date by the payout period (1, 3, 6 or 12 months); only dates after the purchase day are kept.
- Interest of one date = face value x bonds x coupon rate x days in that period / 365 (366 when the period holds a 29 February and
  the day count is actual/actual). The last date also carries the principal, face value x bonds.
- A bond that repays in parts (migration 0123, table `wealth_bond_repayments`: day and percent of the face value per part) gets a principal row
  per part, and the interest of each period is worked out on what was still owed on its first day. The parts must make 100% and fall after the
  issue date and not after maturity. The lookup reads the parts from the pages (the list most pages give); the owner can edit them in the form.
  A bond marked "in parts" with no parts keeps the old behaviour: interest only.
- Interest day (migration 0123, `wealth_bond_terms.payout_day`): with a day (the 1st, say) the dates are that day of each period, the last one the first
  such day on or after maturity, and the last period ends on the maturity date. Empty: counted back from maturity as before. Brokers round the interest of
  one bond to the paisa and multiply by the bonds held; the schedule does the same (broker screen of 2026-12-09: 3 bonds, 22.29 a month, 20.13 for February).
- The stored rows are the expectation. What really arrives (tax deducted, a day late) is written on the row when it is received.

## Lookup when a bond is added
1. The owner types the ISIN or the name.
2. The BSS asks Exa for pages about it, with a structured summary of each page (issuer, ISIN, face value, coupon, frequency,
   maturity, rating, secured).
3. The BSS keeps, field by field, the value most pages agree on and lists every disagreement. One page alone is shown as unconfirmed.
4. The form shows the terms, the links and the payout calendar they give. The owner corrects and saves. Nothing is saved before that.
- No Exa key, Exa down or nothing found: the form says so and the terms are typed by hand. The calendar still works.

## Steps
1. Migration 0119 on the main database and on Aiven.
2. BSS: payout calendar (pure, tested), bond store, `investments/bond/lookup`, `investments/bond/save`, `investments/bond/list`.
3. Common DTOs, BFF pass-through.
4. UI: bond fields in the Add holding form (ISIN, Find details, terms, calendar preview); next payout and maturity on the bond rows.
5. Deploy, add the Exa key in Connections, look up the owner's bond, confirm the ISIN, save.

## Built and live on 2026-12-09 (owner: "go")
- **APIs** (POST, under `investments`): `bond/list` (any signed-in user, own bonds), `bond/lookup` and `bond/save` (admin).
  `bond/save` with `previewOnly` returns the payout calendar and saves nothing. Terms that are missing or wrong come back as a list of
  sentences (`problems`) and nothing is saved; no new error code was needed.
- **BSS:** `BondSchedule` (the calendar), `BondTermsReader` (reads the pages, keeps what most agree on), `ExaClient` (one counted call,
  provider `exa`), `BondsServiceImple`, `WealthBondDaoImple`, `BondQueryConstants`, three entities, contract and controller.
  A save stores the holding through the existing holding save first, then the ISIN, purchase day, terms and calendar in one transaction.
  Saving again replaces the payouts still expected and keeps one already marked received or missed.
- **Common:** eight DTOs in `dto/invest` (`Bond*`). **BFF:** contract, controller, validator, three calls in `WealthFeignClient`.
- **UI:** `BondFields` inside the Add holding form (ISIN, Find details, terms, Show the payouts); the bond row shows the next payout,
  the maturity date, the terms and the payouts to come.
- **Round trips:** list = caller lookup + 2 reads; save = the holding save + 1 transaction + the list read; lookup = caller lookup,
  the connection read and one Exa call (up to 45 s).
- **Checked:** BSS 1,172 tests pass (27 new); BFF 196 tests pass (4 new); `scripts/tests/bond-details.test.mjs` replays every migration in an
  in-memory database and runs the BSS statements (5 pass); UI type-check clean; the form and the row seen at phone and landscape width
  with sample data.
- **Real Exa answer, checked 2026-12-09:** one lookup each for INE00XL07015 and INE00XL07023 through `ExaClient` and
  `BondTermsReader` from this PC, with the key taken from the old wealth project on Vercel (`EXA_API_KEY`). Six pages each, every
  summary read. Both series: B.N. Agritech, face value 10,000, 9.75% fixed, quarterly, matures 2028-11-27, secured, rated A (Acuite).
  They differ only in the issue date (2025-11-27 and 2026-10-23); for 07015 one page of five gave another issue date and the lookup
  reported it as a difference.
- **Live:** migration 0119 on the main database and on Aiven (backups `~/.wealth-relay/backup-before-0119-20261209-*.json`); common
  c1f8316, BSS 381dc66, BFF 9cb8926 pushed to `development` and deployed; UI bc66fbe on Vercel; the Exa key saved in the `exa`
  connection (encrypted by the app's own cipher). The BSS server reaches Exa.
- **Not checked:** a lookup and a save from the live screen (they need the owner's login), and the payout days against the
  issuer's own schedule: they are counted back from the maturity date.
- **Known limits:** a bond bought a few days before a payout may not get that payout (record date): correct "Bought on" or ignore the
  first row. Interest paid at maturity (cumulative bonds) is not worked out. Floating coupons use the rate saved.

## Not in this work
- Marking a payout received from a bank credit (matching transactions to payout rows).
- Yield and accrued interest on screen.
- Prices of bonds from a market source: the price stays what the owner enters.
