# Charbel Ledger — Final engineering review

**Application version:** 11.16  
**Package:** complete static application source; no personal backup data included.

## Fixes delivered

### Canonical transaction architecture

- The canonical transaction engine now builds the reporting transaction list from all statement, manual, Apple Pay, paid-in and cash-in-hand origins.
- All reporting pages consume the canonical engine's backward-compatible transaction projection; they no longer maintain an independent parallel transaction list.
- Each canonical entry has a stable ID, account, date, amount, currency, description, category, kind, transfer identity, reconciliation status and source provenance.
- A statement-backed entry can carry both its statement source and its linked Apple Pay / manual source. Source documents are retained unchanged for auditability.
- Savings-account statement legs are represented in the canonical ledger and can be paired with their current-account counterparts, but are excluded from the P&L compatibility projection to prevent counting the same transfer twice.
- Manual-to-statement matching requires same account, currency, direction, exact cent amount and a date difference of no more than five days. Only unique one-to-one matches are automatic. Ambiguous sources are withheld from reporting rather than silently duplicated.

### Transfer reconciliation

- Implemented cross-account pairing with exact opposite amounts, matching currency, different account IDs, transfer evidence and a maximum date window.
- Uses explicit destination/source hints where present, plus mutual-best unique matching. Ambiguous candidates are not auto-paired.
- Explicit manual transfer pairs created by the entry form retain their shared pair identity.
- Revolut pocket movements and exchange-rate lines are excluded from cross-account transfer matching.
- The Update page now exposes confirmed transfer pairs and unresolved candidates.

### Statement import and audit

- Ledger-template IDs use full transaction descriptions and occurrence counts; short merchant fingerprints no longer collapse separate identical purchases.
- Overlapping template statements merge by stable transaction ID, preserving prior categorization and selecting the earliest opening / latest closing anchors.
- Update includes manual-source, transfer and forecast integrity audits.

## Regression results

Tested against the supplied 27 December 2026 backup (read-only):

| Check | Result |
|---|---:|
| Accounts | 13 |
| Statement documents | 29 |
| Statement transaction origins | 2,498 |
| Existing reporting projection before / after | 2,493 / 2,493 (unchanged) |
| Canonical entries | 2,506 |
| Total source origins | 2,564 |
| Unique manual / Apple Pay matches | 58 |
| Ambiguous manual / Apple Pay matches | 1 |
| Unmatched manual / paid-in sources | 7 (5 live sources + 2 paid-in entries) |
| Confirmed transfer pairs | 54 |
| Transfer legs | 108 |
| Transfer pair integrity | Passed: two opposite equal-amount legs on different accounts per pair |
| Gymlib false transfer pairs | 0 |
| Net worth before / after | €35,246.22 / €35,246.22 |
| Forecast identity checks | Passed |
| Monte Carlo checks | Passed |
| JavaScript syntax | Passed (19 files) |
| Synthetic overlapping import / duplicate-ID tests | Passed |

The 30 transfer candidates that remain unpaired in the supplied backup are shown in the Update audit for review; the engine deliberately does not guess between repeated same-amount top-ups or competing counterpart legs.

The one ambiguous Apple Pay source is 6 November 2026, -€50, SG, Climbing en Seine. It has two possible statement matches and is not auto-merged. The five unmatched live sources and two paid-in entries remain visible in the audit. Closed statement periods continue to use statements as the reporting authority.

## Data and persistence design

The canonical ledger is the single in-memory read model used by the reporting pages. Raw statement files and manual / Apple Pay records remain the persisted source documents so provenance is not destroyed and imports can be reprocessed deterministically. The canonical list is rebuilt from those records on load; this package does not add a second persistent copy of every canonical entry or rewrite the user's backup.

## Remaining constraints

1. FX rates are manually entered. The supplied backup contains no foreign-currency account or dated FX-rate history, so FX conversion could not be regression-tested against a real foreign-currency balance.
2. Transfer candidates that are not uniquely identifiable remain unresolved and require review; they are not automatically paired.
3. No live account data was changed, and no personal backup is bundled in this ZIP.
4. The package defaults to local IndexedDB. If you choose the optional Supabase backend, add its JavaScript v2 UMD client at `vendor/supabase.js` before configuring `config.js`.

## Installation

1. Export a fresh in-app backup and keep a copy of the currently deployed folder.
2. Replace the deployed application folder with the contents of this ZIP.
3. Deploy to the same HTTPS host used by the iPad Home Screen app.
4. Open the Home Screen app and confirm version **11.16**.
5. Existing local / Supabase data remains in its configured store. Do not import an older backup over newer data.

This is the complete application source package, not a backup of financial data.
