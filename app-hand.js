'use strict';
  // ---------- v11.8: your own categories, income into any account, accounts you keep by hand (cash in hand) ----------
  // cfg.cats: [{ name, group: 'in' | 'everyday' | 'save' | 'own', bucket }]  your categories, next to the built-in ones (core.js setCustomCats)
  // cfg.atm:  { to: account key, from: 'YYYY-MM-DD' }  opt-in: SG ATM withdrawals from that day on are a move into that cash account, not spending
  // account.hand = true (cash accounts only): its balance moves with entries you add (S.live entries with hand: true, acct: key)
  //   entry kinds: spend | income | move (a pair of legs sharing `pair`, category 'Between my accounts'); spend and income count in the month, moves only move balances
  const handAccts = () => (S.cfg.accounts || []).filter((a) => a.hand && a.tier === 'cash');
  const acctNm = (a) => String(a.name || a.key).replace(/\s*••\d+/, '');
  const CARD_OF = { SG: 'SG', REV: 'Revolut', TR: 'Trade Republic' };
  const incCats = () => C.incomeCats().filter((c) => c !== 'Salary' && c !== 'Bonus');
  const spendCatsAll = () => C.CATS.filter((c) => c[1] === 'everyday').map((c) => c[0]);
  // where income can be received: bank accounts with statements (it stands in until the statement shows it), accounts kept by hand, savings and investments
  function incomeDests() {
    const cur = []; [['sg', 'SG'], ['rev', 'REV'], ['tr', 'TR']].forEach(([k, c]) => { const a = S.cfg.accounts.find((x) => x.key === k && x.tier === 'cash'); if (a) cur.push(['live:' + c, acctNm(a)]); });
    handAccts().forEach((a) => cur.push(['hand:' + a.key, acctNm(a)]));
    return { cur, sav: PAID_TO_F().map(([k, l]) => ['in:' + k, l]) };
  }
  const incomeDestDefault = () => { const d = incomeDests(); return (d.cur[0] || d.sav[0] || ['live:SG'])[0]; };
  // ---------- the entry sheet: spending, income, balance only; any account; either sign; editable ----------
  // ui.pre holds what an edit pre-fills (and { edit: { t, id } } while editing); ui.qneg flips the sign (refund / reversal / take out); ui.pwin marks income as a one-off windfall
  const P = () => ui.pre || {};
  const negBtn = (label) => `<button type="button" class="btn-sm q-neg ${ui.qneg ? 'on' : ''}" data-act="q-neg" aria-pressed="${!!ui.qneg}" title="Flip the sign">${ui.qneg ? '− ' : '+ '}${label}</button>`;
  const amtBox = (id) => `<label class="q-amt"><span class="sr">Amount in euros</span><span class="q-eur">€</span><input id="${id}" class="inp num" inputmode="decimal" placeholder="0" value="${esc(P().amt != null ? P().amt : '')}" required></label>`;
  const dateBox = (id) => `<input id="${id}" class="inp" type="date" value="${esc(P().date || D.today)}" aria-label="Date">`;
  const goBtn = (l) => `<button class="btn q-go" type="submit">${icon(P().edit ? 'check' : 'plus', 'sm')} ${P().edit ? 'Save' : l}</button>`;
  const allDests = () => { const d = incomeDests(); return [...d.cur, ...d.sav]; };
  function spendForm(hand) {
    const FX = typeof FLEX !== 'undefined' ? FLEX : []; const more = spendCatsAll().filter((c) => !FX.includes(c) && c !== 'Between my accounts');
    const opts = [['', 'Card, as usual'], ['card:Revolut', 'Revolut'], ['card:Trade Republic', 'Trade Republic']].concat(hand.map((a) => [a.key, acctNm(a)]));
    return `<form id="q-form" class="qadd" autocomplete="off">${amtBox('q-amt')}${negBtn('Refund')}
      <div class="q-cats" role="group" aria-label="Category">${FX.map((c) => `<button type="button" class="q-cat ${ui.qcat === c ? 'on' : ''}" data-act="q-cat" data-v="${esc(c)}" aria-pressed="${ui.qcat === c}">${esc(SHORT_CAT[c] || c)}</button>`).join('')}</div>
      <select id="q-cat2" class="sel inp" aria-label="Other category"><option value="">Other category…</option>${more.map((c) => `<option ${ui.qcat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <input id="q-merchant" class="inp" placeholder="Where" aria-label="Where (optional)" value="${esc(P().merchant || '')}">
      <select id="q-from" class="sel inp" aria-label="Paid from">${opts.map(([v, l]) => `<option value="${esc(v)}" ${(ui.qfrom || '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      ${dateBox('q-date')}${goBtn('Add')}</form>`;
  }
  function incomeForm() {
    const d = incomeDests(); const all = allDests(); const sel = ui.pito && all.some((x) => x[0] === ui.pito) ? ui.pito : incomeDestDefault(); ui.pito = sel;
    const cats = incCats(); const cat = cats.includes(ui.pcat) ? ui.pcat : cats[0] || 'Other income & refunds'; ui.pcat = cat;
    const opt = (l) => l.map(([v, n]) => `<option value="${esc(v)}" ${sel === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
    return `<form id="pi-form" class="qadd" autocomplete="off">${amtBox('pi-amt')}${negBtn('Reversal')}
      <select id="pi-cat" class="sel inp" aria-label="Income category">${cats.map((c) => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <div class="seg-ctl" role="group" aria-label="Counts as"><button type="button" class="${ui.pwin ? '' : 'on'}" data-act="p-win" data-v="0" aria-pressed="${!ui.pwin}">Regular</button><button type="button" class="${ui.pwin ? 'on' : ''}" data-act="p-win" data-v="1" aria-pressed="${!!ui.pwin}">One-off windfall</button></div>
      <select id="pi-to" class="sel inp" aria-label="Received in">${d.cur.length ? `<optgroup label="Current accounts and cash">${opt(d.cur)}</optgroup>` : ''}${d.sav.length ? `<optgroup label="Savings and investments">${opt(d.sav)}</optgroup>` : ''}</select>
      <input id="pi-name" class="inp" placeholder="What, e.g. Birthday gift" aria-label="What" value="${esc(P().name || '')}">
      ${dateBox('pi-date')}${goBtn('Add')}
      <p class="sm muted">${ui.pwin ? 'Counts in Money in, but not in your saving rate or usual month.' : 'Counts in Money in and in your saving rate.'}</p></form>`;
  }
  // balance only: an adjustment on a cash account, a move between two, or money from outside into savings or investments. Never Money in, Left over or the saving rate.
  function balanceForm(hand) {
    const d = incomeDests(); const accts = hand.map((a) => ['hand:' + a.key, acctNm(a)]).concat(d.sav); const sel = accts.some((x) => x[0] === ui.bacct) ? ui.bacct : (accts[0] || [''])[0]; ui.bacct = sel;
    const isHand = sel.startsWith('hand:'); const key = sel.slice(sel.indexOf(':') + 1); const others = hand.filter((a) => a.key !== key); const cp = others.some((a) => a.key === ui.bcp) ? ui.bcp : '';
    const recent = Object.values(S.live || {}).filter((e) => e.hand && ((e.kind === 'move' && e.amt > 0) || e.kind === 'adjust')).concat(Object.values((S.overrides || {}).paidIn || {}).filter((e) => e.noIncome)).sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)).slice(0, 6);
    const line = (e) => { const pi = !e.hand; const an = pi ? ((PAID_TO_F().find(([k]) => k === e.to) || [0, e.to])[1]) : acctNm(acct(e.acct)); const fr = e.kind === 'move' && e.from ? acct(e.from) : null;
      const txt = e.kind === 'move' ? `${eur(e.amt, 2)} ${fr ? 'from ' + acctNm(fr) + ' ' : ''}to ${an}` : `${e.amt < 0 ? '−' : '+'}${eur(Math.abs(e.amt), 2)} ${pi ? 'outside money, ' : 'adjustment, '}${an}`;
      return `<li><span class="grow">${esc(fmtDate(e.date))}: ${esc(txt)}${e.name ? ' · ' + esc(e.name) : ''}</span><button type="button" class="btn-x" data-act="${pi ? 'pi-edit' : 'entry-edit'}" data-v="${esc(e.id)}" aria-label="Edit">${icon('edit', 'sm')}</button><button type="button" class="btn-x ${ui.armed === e.id ? 'armed' : ''}" data-act="${pi ? 'pi-del' : 'live-del'}" data-v="${esc(e.id)}" aria-label="Delete">${ui.armed === e.id ? 'Delete?' : icon('x', 'sm')}</button></li>`; };
    if (!accts.length) return '<p class="muted sm">Add a cash account kept “by hand” in Settings, or a savings or investment account, to use this.</p>';
    return `<form id="bal-form" class="qadd" autocomplete="off">${amtBox('bal-amt')}${negBtn('Take out')}
      <select id="bal-acct" class="sel inp" aria-label="Account">${hand.length ? `<optgroup label="Cash kept by hand">${hand.map((a) => `<option value="hand:${a.key}" ${sel === 'hand:' + a.key ? 'selected' : ''}>${esc(acctNm(a))}</option>`).join('')}</optgroup>` : ''}${d.sav.length ? `<optgroup label="Savings and investments">${d.sav.map(([v, n]) => `<option value="${esc(v)}" ${sel === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>` : ''}</select>
      ${isHand && others.length ? `<select id="bal-cp" class="sel inp" aria-label="Other side"><option value="">Adjustment, no other account</option>${others.map((a) => `<option value="${a.key}" ${cp === a.key ? 'selected' : ''}>${ui.qneg ? 'To' : 'From'} ${esc(acctNm(a))}</option>`).join('')}</select>` : ''}
      <input id="bal-name" class="inp" placeholder="Note, e.g. cash found" aria-label="Note" value="${esc(P().name || '')}">
      ${dateBox('bal-date')}${goBtn('Add')}
      <p class="sm muted">${isHand ? (cp ? 'Moves money between your two accounts. Nothing in Money in or Costs.' : 'Changes this account’s balance only. Nothing in Money in, Costs or your saving rate.') : 'Money that came from outside what the ledger tracks. It raises this account but is not income, so it stays out of Money in and your saving rate.'}</p></form>
      ${recent.length ? `<ul class="simple sm mt">${recent.map(line).join('')}</ul>` : ''}`;
  }

  const codeOfCard = { SG: 'SG', REV: 'Revolut', TR: 'Trade Republic' };
  // remove what an edit replaces (a stand-in or hand entry with its pair, or a paid-straight-in entry)
  async function removeEntry(ref) {
    if (!ref) return; if (ref.t === 'pi') { delete (S.overrides.paidIn || {})[ref.id]; persist('overrides'); return; }
    const e0 = S.live[ref.id]; const ids = e0 && e0.pair ? Object.values(S.live).filter((e) => e.pair === e0.pair).map((e) => e.id) : [ref.id];
    for (const id of ids) { delete S.live[id]; if (S.overrides.oneoff) delete S.overrides.oneoff[id]; await deleteLive(id); } persist('overrides');
  }
  const putLive = async (e) => { S.live = S.live || {}; S.live[e.id] = e; await writeLive(e); };
  const newId = (p) => p + Date.now().toString(36) + uid8().slice(0, 4);
  // one entry from the sheet. spec.amt is signed: money in positive, money out negative.
  async function saveEntry(spec) {
    const { mode, amt, date, name } = spec; const at = Date.now();
    if (mode === 'spend') {
      const e = { id: newId('l'), date, amt, cat: spec.cat || 'Other spending', merchant: name, src: 'app', at, _q: true };
      if (spec.from && handAccts().some((a) => a.key === spec.from)) { e.hand = true; e.acct = spec.from; e.kind = 'spend'; } else if (String(spec.from).startsWith('card:')) e.card = spec.from.slice(5);
      await putLive(e); return e.id;
    }
    if (mode === 'income') {
      const [kind, key] = String(spec.dest).split(/:(.*)/s);
      if (kind === 'in') { const id = newId('p'); S.overrides.paidIn = S.overrides.paidIn || {}; S.overrides.paidIn[id] = { id, date, amt, to: key, name, cat: spec.cat, at, ...(spec.win ? { oneoff: true } : {}) }; persist('overrides'); return id; }
      const e = { id: newId('l'), date, amt, cat: spec.cat, merchant: name, name, src: 'app', at, _q: true, ...(spec.win ? { oneoff: true } : {}) };
      if (kind === 'hand') { e.hand = true; e.acct = key; e.kind = 'income'; } else e.card = codeOfCard[key] || 'SG';
      if (spec.win) { S.overrides.oneoff = S.overrides.oneoff || {}; S.overrides.oneoff[e.id] = true; persist('overrides'); }
      await putLive(e); return e.id;
    }
    // balance only
    const [kind, key] = String(spec.dest).split(/:(.*)/s);
    if (kind === 'in') { const id = newId('p'); S.overrides.paidIn = S.overrides.paidIn || {}; S.overrides.paidIn[id] = { id, date, amt, to: key, name, noIncome: true, at }; persist('overrides'); return id; }
    if (spec.cp) { const pair = newId('m'); const abs = Math.abs(amt); const to = amt >= 0 ? key : spec.cp, from = amt >= 0 ? spec.cp : key;
      const leg = (acc, sign, other) => ({ id: 'l' + pair + (sign < 0 ? 'o' : 'i'), date, amt: sign * abs, cat: 'Between my accounts', merchant: 'Move', name, src: 'app', at, _q: true, hand: true, acct: acc, kind: 'move', pair, ...(sign > 0 ? { from: other } : {}) });
      await putLive(leg(from, -1, null)); await putLive(leg(to, 1, from)); return 'l' + pair + 'i'; }
    const e = { id: newId('l'), date, amt, cat: 'Between my accounts', merchant: 'Adjustment', name, src: 'app', at, _q: true, hand: true, acct: key, kind: 'adjust' };
    await putLive(e); return e.id;
  }
  async function submitEntry(mode) {
    const g = (id) => (document.getElementById(id) || {}).value; const pre = ui.pre; const t = todayISO();
    const idAmt = { spend: 'q-amt', income: 'pi-amt', balance: 'bal-amt' }[mode]; const a = num(g(idAmt)); if (isNaN(a) || a === 0) return toast('Type an amount');
    const abs = C.r2(Math.abs(a)); const neg = !!ui.qneg !== (a < 0); // a typed minus flips it too
    let spec;
    if (mode === 'spend') spec = { mode, amt: neg ? abs : -abs, cat: ui.qcat, name: (g('q-merchant') || '').trim(), date: g('q-date') || t, from: g('q-from') || '' };
    else if (mode === 'income') spec = { mode, amt: neg ? -abs : abs, cat: g('pi-cat') || 'Other income & refunds', name: (g('pi-name') || '').trim(), date: g('pi-date') || t, dest: g('pi-to') || ui.pito || incomeDestDefault(), win: !!ui.pwin };
    else { const dest = g('bal-acct') || ui.bacct; spec = { mode, amt: neg ? -abs : abs, name: (g('bal-name') || '').trim(), date: g('bal-date') || t, dest, cp: dest.startsWith('hand:') ? g('bal-cp') || '' : '' }; if (dest.startsWith('hand:')) spec.dest = dest; }
    if (mode === 'spend' && !spec.cat) { const guess = spec.name ? C.categorise({ id: 'q', desc: spec.name.toUpperCase(), det: [], amt: spec.amt, acct: 'LIVE' }, S.rules.list, {}) : null; spec.cat = guess && guess !== 'To classify' && M.bucketOf(S.cfg, guess) !== 'income' ? guess : 'Other spending'; }
    if (pre && pre.edit) await removeEntry(pre.edit);
    await saveEntry(spec); const editing = !!(pre && pre.edit); ui.pre = null; changed();
    const shown = `${spec.amt < 0 ? '−' : ''}${eur(Math.abs(spec.amt), 2)}`;
    toast(editing ? 'Entry updated' : mode === 'spend' ? `Added ${shown}${spec.name ? ' at ' + C.titleCase(spec.name) : ''} · ${spec.cat}` : mode === 'income' ? `Added ${shown} · ${spec.cat}${spec.win ? ' (one-off)' : ''}` : `Added ${shown} balance only`);
    if (mode === 'spend' && !editing) { const q = document.getElementById('q-amt'); if (q) q.focus(); } else { ui.sheetOpen = false; render(); }
  }
  // open an entry in the sheet to change it
  function openEdit(kind, id) {
    let pre = null;
    if (kind === 'pi') { const p = (S.overrides.paidIn || {})[id]; if (!p) return; ui.qneg = p.amt < 0; ui.pwin = !!p.oneoff;
      if (p.noIncome) { ui.qmode = 'balance'; ui.bacct = 'in:' + p.to; pre = { amt: Math.abs(p.amt), name: p.name, date: p.date }; } else { ui.qmode = 'income'; ui.pito = 'in:' + p.to; ui.pcat = p.cat || ui.pcat; pre = { amt: Math.abs(p.amt), name: p.name, date: p.date }; }
      ui.pre = { ...pre, edit: { t: 'pi', id } }; }
    else { let e = S.live[id]; if (!e) return; if (e.pair && e.amt < 0) e = Object.values(S.live).find((x) => x.pair === e.pair && x.amt > 0) || e;
      const cat = liveCat(e);
      if (e.hand && e.kind === 'move') { ui.qmode = 'balance'; ui.qneg = false; ui.bacct = 'hand:' + e.acct; ui.bcp = e.from || ''; }
      else if (e.hand && e.kind === 'adjust') { ui.qmode = 'balance'; ui.qneg = e.amt < 0; ui.bacct = 'hand:' + e.acct; ui.bcp = ''; }
      else if (C.catGroup(cat) === 'in') { ui.qmode = 'income'; ui.qneg = e.amt < 0; ui.pcat = cat; ui.pwin = !!(e.oneoff || (S.overrides.oneoff || {})[e.id]); ui.pito = e.hand ? 'hand:' + e.acct : 'live:' + liveAcct(e); }
      else { ui.qmode = 'spend'; ui.qneg = e.amt > 0; ui.qcat = cat; ui.qfrom = e.hand ? e.acct : ({ REV: 'card:Revolut', TR: 'card:Trade Republic' })[liveAcct(e)] || ''; }
      ui.pre = { amt: Math.abs(e.amt), merchant: e.merchant, name: e.name || (e.merchant !== 'Move' && e.merchant !== 'Adjustment' ? e.merchant : ''), date: e.date, edit: { t: 'live', id: e.id } }; }
    ui.sheetOpen = true; render();
  }

  // ---------- Settings: your categories ----------
  const CAT_TYPES = [['in', 'Income'], ['everyday', 'Spending']];
  function catsCardHtml() {
    const cfg = S.cfg; const L = cfg.cats || []; const arm = (n) => ui.armed === 'cat-' + n;
    const rows = L.map((x) => `<tr><td><input class="inp" data-cat="${esc(x.name)}" data-cf="name" value="${esc(x.name)}" aria-label="Category name"></td>
      <td><select class="sel sm" data-cat="${esc(x.name)}" data-cf="group" aria-label="Type">${CAT_TYPES.map(([v, l]) => `<option value="${v}" ${(x.group === 'in' ? 'in' : 'everyday') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td>${x.group === 'in' ? '<span class="muted sm">Money in</span>' : `<select class="sel sm" data-cat="${esc(x.name)}" data-cf="bucket" aria-label="Bucket">${C.BUCKET6.map(([k, l]) => `<option value="${k}" ${(x.bucket || 'lifestyle') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`}</td>
      <td class="act"><button type="button" class="btn-x ${arm(x.name) ? 'armed' : ''}" data-cat-del="${esc(x.name)}" aria-label="Delete ${esc(x.name)}">${arm(x.name) ? 'Delete?' : icon('x')}</button></td></tr>`).join('');
    return `<section class="card"><details data-k="mycats"><summary><h2 class="inl">My categories</h2><span class="muted sm">Add your own income and spending categories</span></summary><div class="mt">
      <p class="sm muted">Income today: Salary, Bonus, Other income &amp; refunds${L.filter((x) => x.group === 'in').map((x) => ', ' + esc(x.name)).join('')}. Every income category beyond Salary and Bonus counts in Money in and shows as its own line. Built-in categories keep their names; yours can be renamed or deleted. Add rules for yours in Transactions, as for any category.</p>
      ${L.length ? `<div class="tbl-w"><table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Counts in</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
      <form id="cat-form" class="row wrap mt"><input id="cat-name" class="inp grow" placeholder="New category, e.g. Freelance" required aria-label="Category name"><select id="cat-type" class="sel" aria-label="Type">${CAT_TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><select id="cat-bucket" class="sel" aria-label="Bucket for spending">${C.BUCKET6.map(([k, l]) => `<option value="${k}" ${k === 'lifestyle' ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="btn-sm" type="submit">${icon('plus', 'sm')} Add</button></form>
      <p class="sm muted">The bucket applies to spending categories only.</p></div></details></section>`;
  }
  function cashCardHtml() {
    const cfg = S.cfg; const hand = handAccts(); const atm = cfg.atm && hand.some((a) => a.key === cfg.atm.to) ? cfg.atm : null;
    return `<section class="card"><details data-k="cashhand"><summary><h2 class="inl">Cash in hand</h2><span class="muted sm">Accounts you keep by hand, and ATM withdrawals</span></summary><div class="mt">
      <p class="sm muted">Tick “By hand” on a cash account above (or add one) to log what you spend, receive and move on it. Its balance then moves with your entries and the balance you type is only a check. Use + in the header: Spending and Income have a “Paid from” or “Received in” choice, and Move cash moves money between two of these accounts.</p>
      ${hand.length ? `<div class="row wrap"><label class="ctl"><span class="ctl-l">ATM withdrawals from SG go to</span><select id="atm-to" class="sel"><option value="">Nowhere: they count as spending</option>${hand.map((a) => `<option value="${a.key}" ${atm && atm.to === a.key ? 'selected' : ''}>${esc(acctNm(a))}</option>`).join('')}</select></label>
        ${atm ? `<label class="ctl"><span class="ctl-l">From</span><input id="atm-from" class="inp" type="date" value="${esc(atm.from || '')}"></label>` : ''}</div>
      <p class="sm muted">${atm ? `SG withdrawals on or after ${esc(fmtDate(atm.from))} are a move into ${esc(acctNm(acct(atm.to)))}, not spending; you enter what you spend in cash. Earlier ones still count as spending.` : 'Off: an ATM withdrawal counts as spending (as before). Turn it on to count what you actually spend in cash instead, without counting it twice.'}</p>` : ''}
    </div></details></section>`;
  }

  // ---------- renaming and deleting a category of yours: rules, manual choices, entries, plan lines follow ----------
  async function recatEverywhere(from, to) {
    const cfg = S.cfg; (S.rules.list || []).forEach((r) => { if (r[1] === from) r[1] = to; }); persist('rules');
    Object.keys(S.overrides.map || {}).forEach((id) => { if (S.overrides.map[id] === from) S.overrides.map[id] = to; });
    Object.values(S.overrides.paidIn || {}).forEach((e) => { if (e.cat === from) e.cat = to; }); persist('overrides');
    ['bucketMap', 'bucket6'].forEach((k) => { if (cfg[k] && from in cfg[k]) { if (to && !(to in cfg[k])) cfg[k][to] = cfg[k][from]; delete cfg[k][from]; } });
    const A = cfg.assume; if (A) { (A.lines || []).forEach((l) => { if (l.cat === from) l.cat = to; }); if (A.costs && from in A.costs) { if (to && !(to in A.costs)) A.costs[to] = A.costs[from]; delete A.costs[from]; } }
    for (const e of Object.values(S.live || {})) if (e.cat === from) { e.cat = to; await writeLive(e); }
  }
  const usedCat = (n) => (S.rules.list || []).some((r) => r[1] === n) || Object.values(S.overrides.map || {}).includes(n) || Object.values(S.live || {}).some((e) => e.cat === n) || D.txs.some((t) => t.cat === n);

  document.addEventListener('submit', (ev) => {
    const f = ev.target; if (!f || !f.id) return;
    if (f.id === 'cat-form') {
      ev.preventDefault(); ev.stopImmediatePropagation(); const name = document.getElementById('cat-name').value.trim().replace(/\s+/g, ' '); if (!name) return;
      if (C.CATS.some((c) => c[0].toLowerCase() === name.toLowerCase())) return toast('That category already exists');
      const group = document.getElementById('cat-type').value === 'in' ? 'in' : 'everyday'; const bucket = document.getElementById('cat-bucket').value;
      S.cfg.cats = S.cfg.cats || []; S.cfg.cats.push({ name, group, ...(group === 'in' ? {} : { bucket }) }); persist('model'); changed(); toast(`Added ${name}`); return;
    }
    if (f.id === 'q-form' || f.id === 'pi-form' || f.id === 'bal-form') { ev.preventDefault(); ev.stopImmediatePropagation(); submitEntry({ 'q-form': 'spend', 'pi-form': 'income', 'bal-form': 'balance' }[f.id]); return; }
  }, true);
  document.addEventListener('change', async (ev) => {
    const t = ev.target; if (!t || !t.id && !t.dataset) return;
    if (t.id === 'pi-cat') { ui.pcat = t.value; return; }
    if (t.id === 'q-from') { ui.qfrom = t.value; return; }
    if (t.id === 'q-cat2') { ui.qcat = t.value || ui.qcat; render(); return; }
    if (t.id === 'bal-acct') { ui.bacct = t.value; ui.bcp = ''; render(); return; }
    if (t.id === 'bal-cp') { ui.bcp = t.value; render(); return; }
    if (t.id === 'atm-to') { if (!t.value) S.cfg.atm = null; else S.cfg.atm = { to: t.value, from: (S.cfg.atm && S.cfg.atm.from) || C.monthRange(C.budgetMonth(D.today, S.cfg.cutoff), S.cfg.cutoff).from }; persist('model'); changed(); return; }
    if (t.id === 'atm-from') { if (S.cfg.atm && t.value) { S.cfg.atm.from = t.value; persist('model'); changed(); } return; }
    if (t.dataset && t.dataset.cat) {
      const x = (S.cfg.cats || []).find((c) => c.name === t.dataset.cat); if (!x) return; const f = t.dataset.cf;
      if (f === 'name') { const n = t.value.trim().replace(/\s+/g, ' '); if (!n || n === x.name) { t.value = x.name; return; } if (C.CATS.some((c) => c[0].toLowerCase() === n.toLowerCase())) { t.value = x.name; return toast('That category already exists'); }
        const old = x.name; x.name = n; await recatEverywhere(old, n); persist('model'); changed(); toast(`Renamed to ${n}`); return; }
      if (f === 'group') { x.group = t.value === 'in' ? 'in' : 'everyday'; if (x.group === 'in') delete x.bucket; else x.bucket = x.bucket || 'lifestyle'; persist('model'); changed(); return; }
      if (f === 'bucket') { x.bucket = t.value; persist('model'); changed(); return; }
    }
  });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act, v = b.dataset.v;
    if (act === 'q-neg') { ev.stopImmediatePropagation(); ui.qneg = !ui.qneg; render(); return; }
    if (act === 'p-win') { ev.stopImmediatePropagation(); ui.pwin = v === '1'; render(); return; }
    if (act === 'entry-edit') { ev.stopImmediatePropagation(); openEdit('live', v); return; }
    if (act === 'pi-edit') { ev.stopImmediatePropagation(); openEdit('pi', v); return; }
    if (act === 'sheet-close') { ui.pre = null; ui.qneg = false; }
    if (act === 'q-mode') { ui.pre = null; ui.qneg = false; }
  }, true);
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-cat-del]'); if (!b) return; const n = b.dataset.catDel; const x = (S.cfg.cats || []).find((c) => c.name === n); if (!x) return;
    if (ui.armed !== 'cat-' + n) { ui.armed = 'cat-' + n; render(); return; } ui.armed = null;
    const to = x.group === 'in' ? 'Other income & refunds' : 'Other spending'; const used = usedCat(n); const undo = snap('model');
    await recatEverywhere(n, to); S.cfg.cats = S.cfg.cats.filter((c) => c.name !== n); persist('model'); changed(); toast(used ? `Deleted ${n}; its lines moved to ${to}` : `Deleted ${n}`, used ? undefined : undo);
  });
