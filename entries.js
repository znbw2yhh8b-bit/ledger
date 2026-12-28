'use strict';
// Canonical transaction read model. Bank statements and manual/Apple Pay records remain
// immutable source documents; every reporting view is projected from this one entry list.
(function (root) {
  const r2 = (n) => Math.round((+n || 0) * 100) / 100;
  const cents = (n) => Math.round((+n || 0) * 100);
  const day = (a, b) => Math.abs((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 86400000);
  const accountKey = (raw, state) => {
    const s = String(raw || '');
    const accts = state && state.cfg && state.cfg.accounts || [];
    const found = accts.find(a => a.key === s || a.key === s.toLowerCase());
    if (found) return found.key;
    if (/^SG-2341|^SG$/i.test(s)) return 'sg';
    if (/^SG-3118|^LA$/i.test(s)) return 'la';
    if (/^LD|0757/i.test(s)) return 'ld';
    if (/^REV$/i.test(s)) return 'rev';
    if (/^TR$/i.test(s)) return 'tr';
    if (/^FO$/i.test(s)) return 'fo';
    return s || null;
  };
  const currency = (t, st) => t.currency || (st && st.currency) || 'EUR';
  const desc = (t) => String(t.desc || t.merchant || t.name || '');
  const cat = (t) => String(t.cat || t.cat0 || '');
  const ownTransferText = (t) => /\bCHARBEL\b/i.test(desc(t)) || /\bCHEZ:\s*(TRBK|REVO|FTNO|SOGE)/i.test(desc(t));
  const transferEvidence = (t) => {
    const c = cat(t), d = desc(t);
    if (/^Pocket:|^Pocket Withdrawal$|^To pocket\b|^Exchanged to EUR$/i.test(d)) return false; // movements inside a provider account, not between owned accounts
    if (c === 'Between my accounts') return true;
    if (['Livret A', 'LDDS'].includes(c) && /\bVIR\b|TRANSFER|VIREMENT/i.test(d)) return true;
    if (c === 'PEA & investments' && /VERSEMENT|VIREMENT|TRANSFER|TOP.?UP/i.test(d)) return true;
    if (/^Spent via (Revolut|Trade Republic)$/i.test(c) && /TRANSF|VIR|TRANSFER/i.test(d)) return true;
    return ownTransferText(t) && /INCOMING TRANSFER|OUTGOING TRANSFER|PAYMENT FROM|TO CHARBEL|VIR\b|VIREMENT/i.test(d);
  };
  const expectedTarget = (t) => {
    const d = desc(t);
    if (/CHEZ:\s*TRBKFRPP|BQ\s*TRBK|TRADE REPUBLIC/i.test(d)) return 'tr';
    if (/CHEZ:\s*REVOFRP|BQ\s*REVO|REVOLUT/i.test(d)) return 'rev';
    if (/CHEZ:\s*FTNOFRP|FORTUNEO/i.test(d)) return 'fo';
    if (/CARTE\s+X?\d+\s+TRANSF.*REVOLUT/i.test(d)) return 'rev';
    return t.toOwn || (t.to ? accountKey(t.to, state) : null);
  };
  const expectedSource = (t) => {
    const d = desc(t);
    if (/\bFR\d{2}3000\d{5}/i.test(d)) return 'sg';
    if (/\bFR\d{2}2823\d{5}/i.test(d)) return 'tr';
    if (/\bFR\d{2}1659\d{5}/i.test(d)) return 'rev';
    return t.from ? accountKey(t.from, null) : null;
  };
  function pairTransactions(input, state) {
    const txs = (input || []).map(t => ({ ...t }));
    const candidates = txs.filter(t => transferEvidence(t) && t.amt !== 0 && !t.transferId && !t.pair);
    const scored = new Map();
    candidates.forEach(a => {
      const aid = accountKey(a.acct, state), target = a.amt < 0 ? expectedTarget(a) : null, source = a.amt > 0 ? expectedSource(a) : null;
      const xs = candidates.filter(b => {
        const cardTopup = /Apple Pay top-up|CARTE\s+X?\d+\s+TRANSF/i.test(desc(a)) || /Apple Pay top-up|CARTE\s+X?\d+\s+TRANSF/i.test(desc(b));
        if (b.id === a.id || Math.sign(b.amt) !== -Math.sign(a.amt) || cents(b.amt) !== -cents(a.amt) || currency(b) !== currency(a) || day(a.date, b.date) > (cardTopup ? 2 : 5)) return false;
        const bid = accountKey(b.acct, state);
        if (!aid || !bid || aid === bid) return false;
        if (target && bid !== target) return false;
        if (source && aid !== source) return false;
        return true;
      }).map(b => {
        let score = 10;
        if (day(a.date, b.date) === 0) score += 5;
        if (target && accountKey(b.acct, state) === target) score += 100;
        if (source && aid === source) score += 100;
        if (cat(a) === 'Between my accounts' && cat(b) === 'Between my accounts') score += 20;
        if (ownTransferText(a) && ownTransferText(b)) score += 10;
        return { b, score };
      });
      scored.set(a.id, xs);
    });
    const best = new Map();
    scored.forEach((xs, id) => {
      if (!xs.length) return;
      const top = Math.max(...xs.map(x => x.score));
      const winners = xs.filter(x => x.score === top);
      if (winners.length === 1) best.set(id, winners[0].b.id);
    });
    const byId = new Map(txs.map(t => [t.id, t])); const paired = new Set(); let count = 0;
    best.forEach((bid, aid) => {
      if (paired.has(aid) || paired.has(bid) || best.get(bid) !== aid) return;
      const a = byId.get(aid), b = byId.get(bid); if (!a || !b) return;
      const key = 'move:' + [aid, bid].sort().join(':');
      a.transferId = b.transferId = key; a.paired = b.paired = true; a.kind = b.kind = 'transfer';
      paired.add(aid); paired.add(bid); count++;
    });
    // Preserve explicit paired manual legs, which are created together by the entry form.
    const explicit = new Map(); txs.forEach(t => { if (t.pair) { const xs = explicit.get(t.pair) || []; xs.push(t); explicit.set(t.pair, xs); } });
    explicit.forEach((xs, key) => { if (xs.length === 2) xs.forEach(t => { t.transferId = 'manual:' + key; t.paired = true; t.kind = 'transfer'; }); });
    const unresolved = candidates.filter(t => !t.transferId && !t.pair && (scored.get(t.id) || []).length > 0).map(t => ({ id: t.id, date: t.date, amount: t.amt, account: accountKey(t.acct, state), description: desc(t), candidateIds: (scored.get(t.id) || []).map(x => x.b.id) }));
    return { transactions: txs, paired: count + [...explicit.values()].filter(xs => xs.length === 2).length, unresolved };
  }
  function build(state, transactions, audit) {
    state = state || {};
    const stmtByTx = new Map();
    Object.values(state.stmts || {}).forEach(st => (st.tx || []).forEach(t => stmtByTx.set(t.id, st)));
    const entries = (transactions || []).map(t => {
      const st = stmtByTx.get(t.id), live = (state.live || {})[t.id];
      const sources = [];
      if (st) sources.push({ type: 'statement', statementId: st.id, transactionId: t.id });
      if (live) sources.push({ type: live.src === 'applepay' ? 'apple_pay' : 'manual', transactionId: live.id });
      (t._sourceLinks || []).forEach(x => sources.push(x));
      const id = 'entry:' + String(t.id);
      return { id, accountId: accountKey(t.acct, state), date: t.date, amount: r2(t.amt), currency: currency(t, st), description: desc(t), category: cat(t) || null,
        kind: t.kind === 'adjust' ? 'adjustment' : t.transferId || cat(t) === 'Between my accounts' ? 'transfer' : t.amt < 0 ? 'expense' : 'income',
        sources, transferId: t.transferId || null, reconciliation: t._reconciliation || (t._sourceLinks && t._sourceLinks.length ? 'matched' : live ? 'unmatched' : 'statement_only'), legacyId: t.id, reportable: !t._nonReportable, _legacy: t };
    });
    const txIds = new Set((transactions || []).map(t => String(t.id)));
    const ambiguous = audit && audit.ambiguous || [], unmatched = audit && audit.unmatched || [];
    const sourceOnly = (x, status) => ({ id: 'entry:source:' + x.id, accountId: accountKey(x.account, state), date: x.date, amount: r2(x.amount), currency: x.currency || 'EUR', description: x.description || 'Manual entry', category: x.category || null, kind: x.amount < 0 ? 'expense' : 'income', sources: [{ type: x.sourceType || 'manual', transactionId: x.id }], transferId: null, reconciliation: status, legacyId: 'source:' + x.id, reportable: false });
    ambiguous.filter(x => !txIds.has(String(x.id))).forEach(x => entries.push(sourceOnly(x, 'ambiguous')));
    unmatched.filter(x => !txIds.has(String(x.id))).forEach(x => entries.push(sourceOnly(x, 'unmatched')));
    Object.values((state.overrides || {}).paidIn || {}).forEach(e => entries.push({ id: 'entry:paid:' + e.id, accountId: accountKey(e.to, state), date: e.date, amount: r2(e.amt), currency: e.currency || 'EUR', description: e.name || 'Manual entry', category: e.cat || null, kind: e.noIncome ? 'adjustment' : 'income', sources: [{ type: 'manual', transactionId: e.id }], transferId: null, reconciliation: 'unmatched', legacyId: 'paid:' + e.id, reportable: false }));
    const pairedIds = new Set(entries.map(e => e.transferId).filter(Boolean));
    return { entries, transactions: entries.filter(e => e._legacy && e.reportable).map(e => e._legacy), stats: { origins: entries.reduce((n,e)=>n+e.sources.length,0), canonical: entries.length,
      reconciled: entries.filter(e => e.reconciliation === 'matched').length, ambiguous: entries.filter(e => e.reconciliation === 'ambiguous').length, unmatched: entries.filter(e => e.reconciliation === 'unmatched').length,
      transfersPaired: pairedIds.size, transferPairs: pairedIds.size, ambiguousMatches: ambiguous, unmatchedSources: unmatched } };
  }
  root.LedgerEntries = { build, pairTransactions, accountKey };
})(window);
