'use strict';
// One shape for every account and every money movement. Old data is read, never rewritten or removed.
const ACC = (() => {
  const KIND = { cash: 'cash', savings: 'savings', invest: 'investment', locked: 'locked', receivable: 'owed', other: 'other' };
  // adds only the missing fields, so it is safe to run any number of times
  const account = (a) => {
    const d = { id: a.key, kind: KIND[a.tier] || 'other', method: ['invest', 'locked'].includes(a.tier) ? 'value' : a.hand ? 'manual' : 'statement', currency: a.ccy || 'EUR', opened: a.opened || null, closed: null, liquidity: a.avail || a.unlock || 'now', inNetWorth: true };
    Object.keys(d).forEach((k) => { if (a[k] === undefined) a[k] = d[k]; });
    return a;
  };
  const move = (o) => ({ id: o.id, from: o.from || 'outside', to: o.to || 'outside', date: o.date, time: o.at || null, amountOut: o.amt, currencyOut: 'EUR', amountIn: o.amt, currencyIn: 'EUR', fee: 0, category: o.cat || null, note: o.note || '', source: o.source || 'app' });
  const bank = (e) => (/revolut/i.test(e.card || '') ? 'rev' : /trade/i.test(e.card || '') ? 'tr' : 'sg');
  // every typed entry, old shapes included, as a movement
  const movements = (live, paidIn) => {
    const out = [];
    Object.values(live || {}).forEach((e) => {
      const amt = Math.abs(e.amt), me = e.hand ? e.acct : bank(e), base = { ...e, amt, note: e.name || e.merchant, source: e.src };
      if (e.xfer) out.push(move(base));
      else if (e.kind === 'move') { if (e.pair && e.amt < 0) return; const other = e.from || e.to || ((Object.values(live).find((x) => x.pair && x.pair === e.pair && x !== e) || {}).acct); out.push(move({ ...base, from: e.amt > 0 ? other : me, to: e.amt > 0 ? me : other, cat: null })); }
      else out.push(move({ ...base, from: e.amt < 0 ? me : null, to: e.amt > 0 ? me : null }));
    });
    Object.values(paidIn || {}).forEach((p) => out.push(move({ ...p, amt: Math.abs(p.amt), from: p.amt < 0 ? p.to : null, to: p.amt < 0 ? null : p.to, note: p.name })));
    return out;
  };
  const CAT = { la: 'Livret A', ld: 'LDDS', pea: 'PEA & investments' };
  const near = (a, b) => Math.abs(new Date(a) - new Date(b)) <= 5 * 864e5;
  // effect of typed transfers on one account over (from, to]. A leg stops counting once the statements show it.
  const delta = (key, from, to, ctx) => Object.values(ctx.live || {}).filter((e) => e.xfer && (e.from === key || e.to === key) && e.date > from && e.date <= to).reduce((s, e) => {
    const sign = e.to === key ? 1 : -1;
    const covered = Object.values(ctx.stmts || {}).some((x) => ctx.keyOf(x) === key && x.from <= e.date && x.to >= e.date);
    const seen = (ctx.txs || []).some((t) => !t.live && (t.toOwn === key || (CAT[key] && t.cat === CAT[key])) && Math.abs(Math.abs(t.amt) - e.amt) < 0.011 && near(t.date, e.date));
    return covered || seen ? s : s + sign * e.amt;
  }, 0);
  return { account, movements, delta };
})();
if (typeof module !== 'undefined') module.exports = ACC;
