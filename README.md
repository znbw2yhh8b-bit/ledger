# Ledger

A personal finance app for one person, built for the iPad. Plain static files: HTML, CSS and JavaScript. Nothing to install and no build step. It works from any web host.

## Run it

1. Put this folder on any static host. For example, drag it onto Netlify Drop, or use GitHub Pages or Cloudflare Pages. It needs a real `https://` address: opening `index.html` straight from the Files app does not work on iPad.
2. Open the address in Safari on the iPad, tap **Share > Add to Home Screen**, then always open the app from that icon. It runs full-screen, and its data belongs to the Home Screen app, not to Safari tabs.
3. **Settings > Your data > Import data**: choose the `ledger-backup-YYYY-MM-DD.json` exported from the Claude version.

## Files

| File | What it holds |
|---|---|
| `index.html` | Loader: head, manifest, icons, script tags in dependency order |
| `config.js` | Storage choice: empty = this iPad only; Supabase url + anonKey = your Supabase project |
| `storage.js` | **The only code that touches storage.** `Store.init / get / set / list / remove`, two backends (local IndexedDB, Supabase) |
| `core.js` | Shared helpers, statement maths, categories, buckets, pay cycle |
| `entries.js` | Canonical transaction engine: source adapters, unique manual/statement reconciliation, transfer pairing and the compatibility projection consumed by reporting pages |
| `model.js` | The engine: forecast (first column = rest of this year, then 5 full years; PEA block bootstrap on MSCI World EUR history), settings defaults and migration |
| `app-shell.js` | Routing, navigation, page header, persistence (calls `Store`), shared components |
| `app-now.js` | Current cycle, quick add, Apple Pay helpers |
| `app-report.js` | Month report, Transactions |
| `app-wealth.js`, `app-wealth2.js` | Wealth page |
| `app-plan.js` | The one forecast run (`fcRun`), goals |
| `app-time.js`, `app-overtime.js` | Over time (Actuals, Forecast) |
| `app-assume.js` | Assumptions (income, costs, savings order, returns, inflation) |
| `app-update.js` | Update page: add files, month-close checklist, reconciliation, forecast and transaction-integrity audits |
| `app-settings.js` | Settings, Apple Pay log reader |
| `app-events.js` | Click and input handlers |
| `app-files.js` | File readers (Ledger CSV template, Trade Republic, Revolut, SG CSV), export and import, startup |
| `styles.css` | The one stylesheet (light and dark) |
| `manifest.webmanifest`, `icons/` | Home Screen app icons and install metadata |

## Storage keys

Each key holds one JSON value.

| Key | Holds |
|---|---|
| `model` | Settings, accounts and balances, dated manual balance anchors, FX rates, assumptions, savings order, goals, Paul, pay, payslip, PEA holdings and trades, `lastExport` |
| `rules` | `{ list: [[keyword, category, account], ...] }`: your category rules |
| `overrides` | `{ map: {lineId: category}, oneoff: {lineId: true}, reviewed: {cycle: date} }`: category fixes, one-offs, closed cycles |
| `snapshots` | `{ points: {date: {account: balance}}, auto }`: balances recorded at each close (history) |
| `tax` | Earlier tax-file records, kept for history (the page is gone) |
| `model-backup-2026-11b` | One-time copy of the model before the v7 assumptions conversion |
| `stmts/<id>` | One imported bank file: `{ id, account, acctKey, role, from, to, opening, closing, tx: [{ id, date, desc, amt, acct, cat0? }] }` |
| `live/<id>` | One Apple Pay or quick entry: `{ id, date, amt, merchant, cat, card, src }` |

When it opens for the first time on a device, the app also reads `localStorage['ledger.v3']` (and the older `ledger.v1`), if present, and moves them into the store.

## Backup file (Export all data)

`ledger-backup-YYYY-MM-DD.json`:

```json
{
  "app": "ledger",
  "schemaVersion": 1,
  "exportedAt": "2026-11-15T11:00:00.000Z",
  "model": { },
  "rules": { "list": [] },
  "overrides": { "map": {}, "oneoff": {}, "reviewed": {} },
  "snapshots": { "points": {} },
  "tax": { },
  "stmts": { "<id>": { } },
  "live": { "<id>": { } }
}
```

Import accepts this format and the older "Download a backup" format (`v: 3`, with `cfg`). It shows counts and the date range, then replaces everything after you confirm.

On iPad, Export opens the share sheet: choose **Save to Files > iCloud Drive**. The month-close checklist reminds you when your last export is older than the cycle you are closing.

## Monthly close from bank CSVs

The simplest path is the **Ledger CSV template**: one file for all banks, header

```
date,account,amount,description,currency,balance,category,id
```

- **Accounts:** `sg`, `rev`, `fo`, `tr`, `la`, `ld` become statements. `pea`, `other`, `pee`, `pc` and any account key of yours only update the balance, taken from the last row with a balance.
- **Duplicates:** rows receive stable IDs based on account, date, amount, full description and same-row occurrence. Overlapping imports deduplicate by ID, so repeated identical purchases are not collapsed by a short-description match.
- **Categories:** your rules apply, and a filled `category` overrides them. Lines still "To classify" are listed in the close checklist. Classifying one offers "Always file … as …", which saves a new rule.
- **Transfers** between your own accounts are filed as "Between my accounts" by the rules.
- **Balance check:** the file's last balance minus its lines must equal the previous statement's closing. A gap is shown before you save.

### Closing a cycle

A cycle runs from the 23rd to the 22nd and is named by its end month (Nov26 = 23 Oct to 22 Nov). From the 23rd, the app is in the next cycle (Dec26C) and Nov26 waits to be closed on **Update**:

1. **Add statements ending 22 Nov** for SG, Revolut and Trade Republic, cut at the 22nd. An SG statement that stops on the Friday or Saturday before a weekend 22nd counts (banks post nothing at weekends).
2. **Every line has a category.**
3. **Reconcile balances** (Wealth > Reconcile): each account's balance at the previous cycle end plus its own lines must give its statement balance at this cycle end. Fix a gap on one account (a missing or wrong line), then book what is left (cents, interest) with **Book**.
4. **Type your balances** (PEA and the other market values).
5. **Close Nov26A.** Once a cycle has ended it shows as an actual column on Wealth and Over time; until you close it, its Wealth header says "to close".

### How Wealth is built

Every account: end = start + paid in + return. Start is the previous cycle's end; paid in comes from Month.

- **Current accounts, Livret A, LDDS:** balances only ever come from the flows. At a cycle end the statements check them (Reconcile); a difference changes wealth only when you book it (cents, a missed line, Livret A interest in January). During the cycle, the current column adds each account's own lines and Apple Pay entries since the last cycle end. A balance you type is a check, shown in Reconcile under "so far", and never replaces the flows.
- **PEA, PEE, PERCOL:** you type one value per cycle end from the broker or Epsor app. Gain = value − previous value − paid in. Paid in is the transfers into the account, Epsor payments and income you added on Month straight to it (participation, abondement); what is paid in after the day you typed is added until the next value. Buy fees and bonuses inside the account count in the gain. A value typed up to a week after the cycle end (when you close) counts for that cycle, less what was paid in after the end. During the cycle, the current column shows the last cycle-end value plus what was paid in since (a payment you add on Month shows at once), with no gain until the next value. A cycle with no value typed shows no gain. Returns on Wealth also shows each one since the start: paid in, value, gain.

Mid-cycle uploads are checked as they come in: Reconcile shows "Dec26C so far" for each account whose file carries a balance (the template's `balance` column, Revolut's CSV): its balance at the last cycle end plus its lines must give the file's last balance. A gap there means a line is missing or doubled; booking waits for the cycle end. An SG CSV export has no balance, so fill the template's `balance` column to have SG checked mid-cycle.

The bank-specific readers still work: Trade Republic export (cash and PEA), Revolut consolidated statement, SG CSV, plus a column matcher for anything else.

## Apple Pay log

The iPhone automation appends lines to `iCloud Drive/Shortcuts/Ledger/ApplePay.txt`:

```
2026-11-06 12:31 | 4,50 € | Monoprix | SG Visa
```

On the iPad, tap **Update from Apple Pay log** (Month or Update) and pick the file. Only lines not already imported are added, and the count is shown.

## Switching storage to Supabase

1. Create a Supabase project. Then in **Authentication > Users > Add user**, create yourself with an email and a password.
2. In the SQL editor, run:

```sql
create table public.ledger_kv (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.ledger_kv enable row level security;
create policy "own rows" on public.ledger_kv
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

3. In `config.js`, set `url` and `anonKey` from **Project settings > API**. The anon key is meant to be public: row level security keeps the rows yours.
4. Open the app, sign in, then **Settings > Import data** with your latest export. Data is not copied from the iPad automatically.

The optional Supabase backend requires the Supabase JavaScript v2 UMD client at `vendor/supabase.js`. The supplied `config.js` is intentionally blank, so the package runs locally on this iPad by default. If you configure Supabase, add the client file before deployment. The app then saves every change to Supabase and reloads changes from other devices each time you come back to it. If two devices edit the same thing at once, the last save wins.

**Another backend:** write an object with `init`, `get`, `set`, `list` and `remove` in `storage.js`, and pick it in the `Store` line at the bottom. No page needs to change.

## Changes in v11.16

- All reporting pages now consume a canonical transaction projection. Statement, Apple Pay, manual, paid-in and cash-in-hand origins are retained as provenance; matched manual / Apple Pay sources are linked to a single statement-backed canonical entry.
- Reconciliation requires same account, currency, direction and exact cent amount within five days, and only unique one-to-one matches are automatic. Ambiguous and unmatched sources remain visible in Update > Transaction integrity and are not silently double-counted.
- Transfer legs are paired only when the opposite account-side entry is uniquely identifiable. The Update audit shows confirmed pairs and unresolved candidates; same-account Revolut pocket movements and currency-exchange lines are not treated as cross-account transfers.
- Savings-account statement legs are retained in the canonical ledger and paired to their current-account counterparts, while remaining outside the legacy P&L projection to avoid double counting.
- Ledger-template imports now deduplicate by stable transaction ID, not a truncated merchant fingerprint. This preserves separate identical purchases on the same date. Overlapping statement periods are consolidated using stable IDs and the earliest opening / latest closing anchors.
- Existing source documents remain the persisted provenance records. The canonical ledger is deterministically rebuilt from them on load; no destructive backup migration is required.

## Changes in v11.10

- **One entry form** (+ button): an amount, then **From** and **To**. "Outside" is anywhere that is not one of your accounts. Account to Outside is spending; Outside to an account is income; account to account is a move. Pick a category under **For** (income categories, or "Refund of" a spending category). A minus sign flips the direction.
- **Counts as** (shown on money coming in): *Income*, *One-off* (in Money in and Left over, left out of the saving rate, shown as "of which one-off") or *None* (balance only: never Money in, Left over or the saving rate; this is also how you correct a balance or log money from outside paid into savings).
- **Moves between any two accounts**: bank, cash in hand, savings, investments, Other cash, Gold. An account with a statement (SG, Revolut, Trade Republic) gets no entry of its own: its side is the statement line. When that line arrives (same amount, within 5 days) it pairs with your entry and stops counting as spending or income, so nothing is double counted and no offsetting income is needed.
- **Move to…** on any statement line: the category list on a line also has "Moved to my account" (or "Came from my account" for money in). Picking an account marks the line as a move and records the other side. Picking a normal category again undoes it.
- **One Entry view**: every line (statement, Apple Pay, form, paid-in, move) is read as the same record: amount, From, To, category, counts as, note, source. Month figures worked out only from those two sides match the app's Left over in all 14 months of your backup. Data is still stored in the same backup format.
- **Edit** (pencil on every entry you added) reopens the same form. Savings and investments can be paid into or taken out of as balance-only entries.
- **Month list**: amounts, actions and flags now sit in their own columns; your own entries are tagged "Added" (Apple Pay entries "Apple Pay", cash "By hand").
- A savings balance changed by an entry shows as not yet reconciled on Wealth until you type the new balance, same as any other direct payment.

## Changes in v11.8

- **Your own categories** (Settings, My categories): add income or spending categories, rename or delete the ones you added. Every income category beyond Salary and Bonus counts in Money in and shows as its own line under Other income on Month. Built-in categories keep their names. Stored in `model.cats`.
- **Income into any account**: the + sheet's Income tab has a category and a "Received in" list: current accounts (stands in until the statement shows the same amount), cash accounts kept by hand, savings and investments (paid straight in, as before).
- **Cash in hand**: tick "By hand" on a cash account (or add one that way). Spending can be "Paid from" it, income "Received in" it, and "Move cash" moves money between two such accounts. Its Wealth balance = last cycle-end balance + your entries; the typed balance is only a check. Entries are `live/<id>` with `hand: true, acct: <key>`.
- **ATM withdrawals** (Settings, Cash in hand): opt-in, from a date you choose, an SG ATM withdrawal is a move into the chosen cash account instead of spending. Stored in `model.atm`.
- **The balance check follows the accounts list**: month close, the balance sheet, Data freshness and Wealth now cover every account (except owed-to-you and the rent deposit); an account without bank files needs a typed value each close, whatever its type. The balance sheet lists zero balances too.

## Changes in v11.7

- The forecast starts from the latest closed cycle (closed on Update), with Wealth's balances at its end. The rest of that fiscal year is the first column, FY27E ("1A + 11F"): each line's year total less what the closed cycles already show (a bonus half or participation already paid is not planned again), so the year adds up to the assumption. Then five full fiscal years. From an October close it is five full years, as before.
- Assumption years (from / until) start at the part year when there is one.
- The version shows under the menu ("Saved on this iPad · v11.7").

## Changes in v11.6

- A payment into the PEA, PEE or PERCOL added on Month (or a PEA line) shows on Wealth at once: during the cycle these accounts are last cycle-end value + paid in, with no gain until you type the next value.
- A market value typed up to 7 days after a cycle end counts for that cycle (you type it when you close).
- Typed balances now record which accounts you typed and when, so an untouched account is not taken as typed, and a payment added later the same day counts after the value.

## Changes in v11.5

- Wealth is flows only for current accounts, Livret A and LDDS, today included: typed balances are checks (Reconcile, "so far"), not overrides.
- Returns: a "since the start" table for PEA, PEE and PERCOL (start, paid in, value, gain, gain on money in).
- Close step 4 asks only for values you alone can give: PEA, PEE, PERCOL and accounts without bank files (Fortuneo).

## Changes in v11.4

- PEA, PEE and PERCOL follow the money paid in: a typed value is carried to the cycle end (and to today) with the payments made after it, so only real market moves show as gain or loss.

## Changes in v11.3

- Wealth today moves with the month: statements and Apple Pay entries after your last check-in update current accounts, Livret A and LDDS, in the current column, the headline and the split.
- Reconcile checks files uploaded mid-cycle ("Dec26C so far"), each at its own last balance.

## Changes in v11.2

- The current cycle follows the pay cycle: from the 23rd, Nov26 has ended and moves to the actual columns on Wealth and Over time; Dec26C is the current column.
- An SG statement that stops on a weekend before the 22nd now covers the cycle (it blocked Nov26, whose statement ends on Saturday 21 Nov).
- Wealth actual columns take each account's balance at the cycle end from its statements first (before check-ins typed during the month); Livret A and LDDS from the SG transfers; an account whose first file starts later counts as not open yet.
- Reconcile on Wealth: only ended cycles, one open table per group with each account's start, lines, expected and statement balance, the source of each figure, and the part of the difference no account explains.
- Close step 3 is that Reconcile; its button opens it.
- A Revolut or Trade Republic line from "M. Charbel Alhelou" is a move between current accounts, not Livret A (a Livret A at SG only pays to the SG current account).

## Removed in this version

- Tax file page, with its document storage, AI document check and zip download. Its saved records stay in the `tax` key and in exports.
- Claude account sync, Claude downloads, the Resources PDFs, and the PDF statement and payslip readers.
- Alpha Vantage: no code called it any more. The last mention is gone.
