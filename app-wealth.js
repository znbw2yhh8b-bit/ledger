'use strict';
  // ---------- goals (Wealth page) ----------
  function goalsCard() {
    const gs = goalStatus(); if (!gs.length) return '';
    // EUR once in the header; each row: now, the bar, the target; then the expected date alone (rules B and D)
    return '<section class="card"><div class="card-h"><h2>Goals</h2><span class="muted sm">EUR: now, then target</span></div><ul class="bars">' + gs.map((g) => barRow({ label: esc(g.name), value: g.now, fmt: (v) => frNum(Math.round(v)), max: g.target, right: '<span class="br-c num">' + frNum(Math.round(g.target)) + '</span>', detail: g.reached ? 'Reached' : g.date ? 'Expected ' + ML(g.date.slice(0, 7), true) : 'Not by ' + M.yearCode(fcY1() + M.FC_YEARS - 1, 'F') })).join('') + '</ul></section>';
  }
  // the form to type today's balances; `only` limits it to some accounts (month close shows the ones to check)
  function balances(only) {
    const cfg = S.cfg; let rows = ''; const pick = only ? cfg.accounts.filter((a) => only.includes(a.key)) : cfg.accounts;
    const latestStatement = (a) => Object.values(S.stmts || {}).filter((st) => M.statementAccountKey(st) === a.key && st.closing != null).sort((x, y) => (y.to || '').localeCompare(x.to || ''))[0] || null;
    for (const [t, l] of TIERS) {
      const as = pick.filter((a) => a.tier === t); if (!as.length) continue;
      rows += `<tr class="grp-h"><td colspan="3">${esc(l)}</td></tr>` + as.map((a) => {
        const profile = M.accountProfile(a); const statementManaged = profile.balanceMethod === 'statement'; const st = statementManaged ? latestStatement(a) : null;
        const impact = fxImpact(a); const saved = isForeign(a) ? `${moneyNative(a.balCur, a.cur)}<div class=\"muted sm\">≈ ${eur(a.balance, 2)}${impact == null ? '' : ` · FX ${impact >= 0 ? '+' : '−'}${eur(Math.abs(impact), 2)}`}</div>` : eur(a.balance);
        const status = statementManaged ? (st ? `Statement · ${fmtDate(st.to)}` : 'Statement-managed · no statement imported') : `${profile.balanceMethod === 'manual' ? 'Manual balance' : 'Valuation'} · ${a.asOf ? fmtDate(a.asOf) : 'not recorded'}`;
        const entry = statementManaged ? `<span class="muted sm">${st ? eur(st.closing, 2) : '—'}<div>${esc(status)}</div></span>` : a.fromHold ? `<a class="sm" href="#hold">Update prices in Holdings</a>` : `<input class="inp num w8" inputmode="decimal" data-xacct="${a.key}" data-ledger="${(isForeign(a) ? +a.balCur || 0 : +a.balance || 0).toFixed(2)}" data-cur="${currencyOf(a)}" placeholder="${isForeign(a) ? 'in ' + currencyOf(a) : 'type it'}" aria-label="${esc(a.name)} balance"><div class="gap sm" id="gap-${a.key}"></div>`;
        return `<tr class="${(+a.balance || 0) === 0 ? 'zero' : ''}"><td>${esc(a.name)}<div class="muted sm">${esc(status)}</div></td><td class="num"><b>${saved}</b><div class="muted sm">${fmtDate(a.asOf)}</div></td><td class="num">${entry}</td></tr>`;
      }).join('');
    }
    const manualCount = (cfg.balanceAnchors || []).length;
    return `<form id="xcheck"><div class="row wrap mb"><label class="ctl"><span class="ctl-l">Balance date</span><input class="inp" type="date" id="xcheck-date" value="${D.today}" max="${D.today}" required></label><span class="muted sm grow">Statement-managed accounts are read from their statements. Enter values only for manually valued accounts.</span></div><div class="tbl-w"><table class="tbl xc"><thead><tr><th>Account</th><th class="num">Saved value</th><th class="num">New value</th></tr></thead><tbody>${rows}
      ${only ? '' : `<tr class="tot"><td>Net worth</td><td class="num">${eur(D.nw)}</td><td></td></tr>`}</tbody></table></div>
      <div class="row end"><span class="muted sm grow">${manualCount} manual balance record${manualCount === 1 ? '' : 's'} retained in history. Saving does not overwrite earlier records.</span><button class="btn-sm" type="submit">Save balances</button></div></form>`;
  }

  // ---------- small helpers that other pages still use (Holdings and the Alpha Vantage price feed were removed 13 Nov 2026) ----------
  const H = () => [];
  const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '');
  const pctS = (v) => `${Math.round(v * 100)}%`;
  const pctSg = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)}%`;
  const isoD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // FX rates are EUR per one unit of foreign currency; points are user-entered and date-effective.
  const FX_CURRENCIES = ['USD', 'GBP', 'CHF', 'AED', 'PLN', 'CAD', 'LBP'];
  const currencySymbol = (c) => ({ EUR:'€', USD:'$', GBP:'£', CHF:'CHF', AED:'AED', PLN:'zł', CAD:'C$', LBP:'LBP' }[c] || c || '€');
  const currencyOf = (a) => a && a.cur || 'EUR';
  const isForeign = (a) => !!(a && a.cur && a.cur !== 'EUR');
  const isUsd = (a) => !!(a && a.cur === 'USD'); // compatibility for older screens
  const nativeBalance = (a) => isForeign(a) ? (+a.balCur || 0) : (+a.balance || 0);
  const fxImpact = (a) => { if (!isForeign(a) || a.balCur == null) return 0; const now = fxRate(a.cur); const base = +a.balanceFxRate || fxRate(a.cur, a.asOf); return now && base ? C.r2((+a.balCur || 0) * (now - base)) : null; };
  const moneyNative = (v, c) => frNum(+v || 0, 2) + '\u00a0' + currencySymbol(c);
  const usdTxt = (v) => moneyNative(v, 'USD');
  function fxRate(cur, date) {
    if (!cur || cur === 'EUR') return 1;
    const list = (S.cfg.fxRates && S.cfg.fxRates[cur]) || [];
    const valid = list.filter(x => x && x.date && +x.rate > 0 && (!date || x.date <= date)).sort((a,b) => a.date.localeCompare(b.date));
    if (valid.length) return +valid[valid.length - 1].rate;
    if (cur === 'USD') {
      const h = S.cfg.avFxH && S.cfg.avFxH.r || []; let r = null;
      h.forEach(([d,v]) => { if ((!date || d <= date) && +v > 0) r = +v; });
      const now = S.cfg.avFx;
      if (now && +now.r > 0 && (!date || !now.d || now.d <= date)) r = +now.r;
      if (r) return r;
    }
    return null;
  }
  const fxNow = () => { const r = fxRate('USD'); return r ? { r, d: D.today } : null; };
  function fxAt(d, cur='USD') { return fxRate(cur, d); }
  function usdSync() {
    S.cfg.accounts.forEach(a => {
      if (!isForeign(a) || a.balCur == null) return;
      const r = fxRate(a.cur);
      if (r) { a.balance = C.r2(+a.balCur * r); const pts = (S.cfg.fxRates && S.cfg.fxRates[a.cur]) || []; a.fxAt = pts.length ? pts.slice().sort((x,y)=>x.date.localeCompare(y.date)).slice(-1)[0].date : (S.cfg.avFx && S.cfg.avFx.d) || null; }
    });
  }
  async function fxDaily() { /* no external rate feed is assumed */ }
  function holdSync() { /* no holdings */ }
  function vHold() { location.hash = 'worth'; return ''; }
  function feeCard() { return ''; }
