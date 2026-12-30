'use strict';
  // ---------- v11.8: your own categories, income into any account, accounts you keep by hand (cash in hand) ----------
  // cfg.cats: [{ name, group: 'in' | 'everyday' | 'save' | 'own', bucket }]  your categories, next to the built-in ones (core.js setCustomCats)
  // cfg.atm:  { to: account key, from: 'YYYY-MM-DD' }  opt-in: SG ATM withdrawals from that day on are a move into that cash account, not spending
  // account.hand = true (cash accounts only): its balance moves with entries you add (S.live entries with hand: true, acct: key)
  //   entry kinds: spend | income | move (a pair of legs sharing `pair`, category 'Between my accounts'); spend and income count in the month, moves only move balances
  const handAccts = () => (S.cfg.accounts || []).filter((a) => a.hand);
  const acctNm = (a) => String(a.name || a.key).replace(/\s*••\d+/, '');
  const CARD_OF = { SG: 'SG', REV: 'Revolut', TR: 'Trade Republic' };
  const incCats = () => C.incomeCats().filter((c) => c !== 'Salary' && c !== 'Bonus');
  const spendCatsAll = () => C.CATS.filter((c) => c[1] === 'everyday').map((c) => c[0]);
  // where income can be received: bank accounts with statements (it stands in until the statement shows it), accounts kept by hand, savings and investments
  function incomeDests() {
    const cur = []; [['sg', 'SG'], ['rev', 'REV'], ['tr', 'TR']].forEach(([k, c]) => { const a = S.cfg.accounts.find((x) => x.key === k && x.tier === 'cash'); if (a) cur.push(['live:' + c, acctNm(a)]); });
    handAccts().forEach((a) => cur.push(['hand:' + a.key, acctNm(a)]));
    return { cur, sav: PAID_TO_F().filter(([k]) => !handAccts().some((a) => a.key === k)).map(([k, l]) => ['in:' + k, l]) };
  }
  const incomeDestDefault = () => { const d = incomeDests(); return (d.cur[0] || d.sav[0] || ['live:SG'])[0]; };
  // ---------- the entry sheet: one form, money going From somewhere To somewhere ----------
  // "Outside" is anywhere that is not one of your accounts. From an account to Outside is spending; from Outside to an account is income (or a refund, or a balance-only top-up);
  // between two of your accounts is a move. ui.ef = { from, to, cat, counts }; ui.pre holds what the fields show (and { edit: { t, id } } while editing).
  const P = () => ui.pre || {};
  const BANK_KEY = { 'live:SG': 'sg', 'live:REV': 'rev', 'live:TR': 'tr' };
  const BANK_CARD = { 'live:SG': '', 'live:REV': 'card:Revolut', 'live:TR': 'card:Trade Republic' };
  function acctList() { const d = incomeDests(); return d.cur.map(([v, n]) => ({ v, n, g: v.startsWith('hand:') ? 'Cash in hand' : 'Bank' })).concat(d.sav.map(([v, n]) => ({ v, n, g: 'Savings and investments' }))); }
  const acctName = (v) => (v === 'out' ? 'Outside' : ((acctList().find((x) => x.v === v) || {}).n || v));
  const isIn = (v) => String(v).startsWith('in:'), isHandV = (v) => String(v).startsWith('hand:'), isBank = (v) => String(v).startsWith('live:');
  function toChoices(from) { const A = acctList(); return from === 'out' ? A : A.filter((x) => x.v !== from); }
  function efState() {
    const A = acctList(); const ef = ui.ef || (ui.ef = { from: (A.find((x) => isBank(x.v)) || A[0] || { v: 'out' }).v, to: 'out', cat: '', counts: 'income' });
    if (ef.from !== 'out' && !A.some((x) => x.v === ef.from)) ef.from = 'out';
    if (ef.to !== 'out' && !A.some((x) => x.v === ef.to)) ef.to = 'out';
    if (ef.from === 'out' && ef.to === 'out') ef.to = (A[0] || { v: 'out' }).v;
    if (ef.from !== 'out') { const ok = [{ v: 'out' }].concat(toChoices(ef.from)); if (!ok.some((x) => x.v === ef.to)) ef.to = 'out'; }
    const k = efKind(ef); if (k === 'spend' && ef.cat && C.catGroup(ef.cat) === 'in') ef.cat = ''; if (k !== 'spend' && k !== 'income' && k !== 'refund') ef.cat = '';
    if (ef.counts === 'none' && ef.to && isBank(ef.to)) ef.counts = 'income';
    return ef;
  }
  function efKind(ef) {
    if (ef.from === 'out') return ef.cat && C.catGroup(ef.cat) !== 'in' && ef.counts !== 'none' ? 'refund' : ef.counts === 'none' ? 'none' : 'income';
    if (ef.to === 'out') return isIn(ef.from) ? 'takeout' : 'spend';
    return 'move';
  }
  const SUMMARY = { spend: 'Spending. Counts in your costs.', refund: 'Refund. Lowers that category’s spending.', income: '', none: 'Balance only. Not in Money in, Left over or your saving rate.', takeout: 'Balance only. Not in your costs.', move: 'A move between your accounts. Not in the month.' };
  function summaryLine(ef) { const k = efKind(ef); if (k === 'income') return ef.counts === 'oneoff' ? 'In Money in and Left over, left out of your saving rate.' : 'Counts in Money in and in your saving rate.'; if (k === 'move' && (isBank(ef.from) || isBank(ef.to))) return SUMMARY.move + ' If cash withdrawals are already set up in Settings, skip this.'; return SUMMARY[k]; }
  const optHtml = (list, sel) => list.map((x) => `<option value="${esc(x.v)}" ${sel === x.v ? 'selected' : ''}>${esc(x.n)}</option>`).join('');
  const grouped = (list, sel) => { const gs = []; list.forEach((x) => { let g = gs.find((y) => y[0] === x.g); if (!g) gs.push(g = [x.g, []]); g[1].push(x); }); return gs.map(([g, l]) => `<optgroup label="${esc(g)}">${optHtml(l, sel)}</optgroup>`).join(''); };
  const row = (label, inner, id) => `<label class="er"><span class="er-l">${label}</span><span class="er-v">${inner}</span></label>`;
  function entryForm() {
    const ef = efState(); const A = acctList(); const k = efKind(ef); const ed = !!P().edit;
    if (!A.length) return '<p class="muted sm">Add an account in Settings to log entries.</p>';
    const fromSel = `<select id="e-from" aria-label="From"><option value="out" ${ef.from === 'out' ? 'selected' : ''}>Outside</option>${grouped(A, ef.from)}</select>`;
    const tc = toChoices(ef.from); const toSel = `<select id="e-to" aria-label="To">${ef.from === 'out' ? '' : `<option value="out" ${ef.to === 'out' ? 'selected' : ''}>Outside</option>`}${grouped(tc, ef.to)}</select>`;
    let forRow = '';
    if (k === 'spend') { const cats = spendCatsAll().filter((c) => c !== 'Between my accounts'); forRow = row('For', `<select id="e-cat" aria-label="Category"><option value="">Guess from the note</option>${cats.map((c) => `<option ${ef.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`); }
    else if (k === 'income' || k === 'refund') { const ic = incCats(); const cur = ef.cat || ic[0] || 'Other income & refunds'; const rf = isIn(ef.to) ? [] : spendCatsAll().filter((c) => c !== 'Between my accounts');
      forRow = row('For', `<select id="e-cat" aria-label="Category"><optgroup label="Income">${ic.map((c) => `<option ${cur === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>${rf.length ? `<optgroup label="Refund of">${rf.map((c) => `<option ${cur === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>` : ''}</select>`); }
    const showCounts = ef.from === 'out' && k !== 'refund'; const cnt = [['income', 'Income'], ['oneoff', 'One-off']].concat(isBank(ef.to) ? [] : [['none', 'None']]);
    const counts = showCounts ? `<div class="er"><span class="er-l">Counts as</span><div class="seg-ctl" role="group" aria-label="Counts as">${cnt.map(([v, l]) => `<button type="button" class="${ef.counts === v ? 'on' : ''}" data-act="e-count" data-v="${v}" aria-pressed="${ef.counts === v}">${l}</button>`).join('')}</div></div>` : '';
    const nameLab = k === 'move' ? 'Note' : k === 'spend' ? 'Where' : 'What';
    return `<form id="e-form" class="eform" autocomplete="off">
      <label class="e-amt"><span class="sr">Amount in euros</span><span class="q-eur">€</span><input id="e-amt" class="inp num" inputmode="decimal" placeholder="0" value="${esc(P().amt != null ? P().amt : '')}" required></label>
      <div class="er-list">${row('From', fromSel)}${row('To', toSel)}${forRow}${counts}
        ${row(nameLab, `<input id="e-name" placeholder="Optional" value="${esc(P().name || '')}" aria-label="${nameLab}">`)}${row('Date', `<input id="e-date" type="date" value="${esc(P().date || D.today)}" aria-label="Date">`)}</div>
      <p class="sm muted e-sum">${esc(summaryLine(ef))}</p>
      <button class="btn q-go" type="submit">${ed ? 'Save' : 'Add'}</button></form>`;
  }
  // keep what is typed when the form redraws
  function keepTyped() { const g = (id) => (document.getElementById(id) || {}).value; if (!document.getElementById('e-form')) return; ui.pre = { ...(ui.pre || {}), amt: g('e-amt'), name: g('e-name'), date: g('e-date') }; }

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
    if (mode === 'xfer') { const e = { id: newId('l'), date, amt, from: spec.from, to: spec.to, cat: 'Between my accounts', merchant: 'Move', name, src: 'app', at, _q: true, xfer: true, hand: true }; await putLive(e); return e.id; }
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
    if (mode === 'move1') { const e = { id: newId('l'), date, amt, cat: 'Between my accounts', merchant: 'Move', name, src: 'app', at, _q: true, hand: true, acct: spec.hkey, kind: 'move', ...(amt > 0 ? { from: spec.bank } : { to: spec.bank }) }; await putLive(e); return e.id; }
    // balance only
    const [kind, key] = String(spec.dest).split(/:(.*)/s);
    if (kind === 'in') { const id = newId('p'); S.overrides.paidIn = S.overrides.paidIn || {}; S.overrides.paidIn[id] = { id, date, amt, to: key, name, noIncome: true, at }; persist('overrides'); return id; }
    if (spec.cp) { const pair = newId('m'); const abs = Math.abs(amt); const to = amt >= 0 ? key : spec.cp, from = amt >= 0 ? spec.cp : key;
      const leg = (acc, sign, other) => ({ id: 'l' + pair + (sign < 0 ? 'o' : 'i'), date, amt: sign * abs, cat: 'Between my accounts', merchant: 'Move', name, src: 'app', at, _q: true, hand: true, acct: acc, kind: 'move', pair, ...(sign > 0 ? { from: other } : {}) });
      await putLive(leg(from, -1, null)); await putLive(leg(to, 1, from)); return 'l' + pair + 'i'; }
    const e = { id: newId('l'), date, amt, cat: 'Between my accounts', merchant: 'Adjustment', name, src: 'app', at, _q: true, hand: true, acct: key, kind: 'adjust' };
    await putLive(e); return e.id;
  }
  const codeOf = (v) => (isHandV(v) ? v.slice(5) : BANK_CARD[v] || '');
  const valOfKey = (key) => { if (!key) return 'out'; if (acct(key) && acct(key).hand) return 'hand:' + key; const m = { sg: 'live:SG', rev: 'live:REV', tr: 'live:TR' }[key]; return m || 'in:' + key; };
  const keyOfV = (v) => ({ 'live:SG': 'sg', 'live:REV': 'rev', 'live:TR': 'tr' }[v] || v.replace(/^(hand|in):/, ''));
  async function submitEntry() {
    const g = (id) => (document.getElementById(id) || {}).value; const pre = ui.pre; const t = todayISO(); const ef = efState(); const k = efKind(ef);
    const a = num(g('e-amt')); if (isNaN(a) || a === 0) return toast('Type an amount');
    const abs = C.r2(Math.abs(a)), sg = a < 0 ? -1 : 1; const name = (g('e-name') || '').trim(), date = g('e-date') || t; let spec;
    if (k === 'spend') spec = { mode: 'spend', amt: -sg * abs, cat: ef.cat, name, date, from: codeOf(ef.from) };
    else if (k === 'refund') spec = { mode: 'spend', amt: sg * abs, cat: ef.cat, name, date, from: codeOf(ef.to) };
    else if (k === 'income') spec = { mode: 'income', amt: sg * abs, cat: ef.cat || incCats()[0] || 'Other income & refunds', name, date, dest: ef.to, win: ef.counts === 'oneoff' };
    else if (k === 'none') spec = { mode: 'balance', amt: sg * abs, name, date, dest: ef.to, cp: '' };
    else if (k === 'takeout') spec = { mode: 'balance', amt: -sg * abs, name, date, dest: ef.from, cp: '' };
    else { let f = ef.from, to = ef.to; if (sg < 0) [f, to] = [to, f]; spec = { mode: 'xfer', amt: abs, name, date, from: keyOfV(f), to: keyOfV(to) }; }
    if (spec.mode === 'spend' && !spec.cat) { const guess = spec.name ? C.categorise({ id: 'q', desc: spec.name.toUpperCase(), det: [], amt: spec.amt, acct: 'LIVE' }, S.rules.list, {}) : null; spec.cat = guess && guess !== 'To classify' && C.catGroup(guess) !== 'in' ? guess : 'Other spending'; }
    if (pre && pre.edit) await removeEntry(pre.edit);
    await saveEntry(spec); const editing = !!(pre && pre.edit); ui.pre = null; if (editing) ui.ef = null; changed();
    const shown = `${a < 0 ? '−' : ''}${eur(abs, 2)}`;
    toast(editing ? 'Entry updated' : `Added ${shown}${spec.name ? ' · ' + C.titleCase(spec.name) : ''}`);
    if (editing) { ui.sheetOpen = false; render(); } else { render(); const q = document.getElementById('e-amt'); if (q) q.focus(); }
  }
  // open an entry in the sheet to change it
  function openEdit(kind, id) {
    let ef = null, pre = null; const nm = (e) => e.name || (e.merchant !== 'Move' && e.merchant !== 'Adjustment' ? e.merchant : '');
    if (kind === 'pi') { const p = (S.overrides.paidIn || {})[id]; if (!p) return; const v = 'in:' + p.to;
      if (p.noIncome) { ef = p.amt >= 0 ? { from: 'out', to: v, cat: '', counts: 'none' } : { from: v, to: 'out', cat: '', counts: 'income' }; pre = { amt: p.amt >= 0 ? p.amt : Math.abs(p.amt) }; }
      else { ef = { from: 'out', to: v, cat: p.cat || '', counts: p.oneoff ? 'oneoff' : 'income' }; pre = { amt: p.amt }; }
      pre = { ...pre, name: p.name, date: p.date, edit: { t: 'pi', id } }; }
    else { let e = S.live[id]; if (!e) return; if (e.pair && e.amt < 0) e = Object.values(S.live).find((x) => x.pair === e.pair && x.amt > 0) || e;
      if (e.xfer) { ef = { from: valOfKey(e.from), to: valOfKey(e.to), cat: '', counts: 'income' }; pre = { amt: e.amt }; }
      const cat = liveCat(e); const av = e.hand ? 'hand:' + e.acct : 'live:' + liveAcct(e);
      if (e.xfer) { /* set above */ }
      else if (e.hand && e.kind === 'move') { const h = 'hand:' + e.acct; if (e.pair || e.amt > 0) ef = { from: valOfKey(e.from), to: h, cat: '', counts: 'income' }; else ef = { from: h, to: valOfKey(e.to), cat: '', counts: 'income' }; pre = { amt: Math.abs(e.amt) }; }
      else if (e.hand && e.kind === 'adjust') { ef = { from: 'out', to: av, cat: '', counts: 'none' }; pre = { amt: e.amt }; }
      else if (C.catGroup(cat) === 'in') { ef = { from: 'out', to: av, cat, counts: e.oneoff || (S.overrides.oneoff || {})[e.id] ? 'oneoff' : 'income' }; pre = { amt: e.amt }; }
      else if (e.amt < 0) { ef = { from: av, to: 'out', cat, counts: 'income' }; pre = { amt: Math.abs(e.amt) }; }
      else { ef = { from: 'out', to: av, cat, counts: 'income' }; pre = { amt: e.amt }; }
      pre = { ...pre, name: nm(e), date: e.date, edit: { t: 'live', id: e.id } }; }
    ui.ef = ef; ui.pre = pre; ui.sheetOpen = true; render();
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
    const cfg = S.cfg; const hand = handAccts().filter((a) => a.tier === 'cash'); const atm = cfg.atm && hand.some((a) => a.key === cfg.atm.to) ? cfg.atm : null;
    return `<section class="card"><details data-k="cashhand"><summary><h2 class="inl">Cash in hand</h2><span class="muted sm">Accounts you keep by hand, and ATM withdrawals</span></summary><div class="mt">
      <p class="sm muted">Set “Updated by” to Manual entries on an account above to log what you spend, receive and move on it. Its balance is your latest typed balance plus the entries after it. Use + in the header: Spending and Income have a “Paid from” or “Received in” choice, and Move cash moves money between two of these accounts.</p>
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
    if (f.id === 'e-form') { ev.preventDefault(); ev.stopImmediatePropagation(); submitEntry(); return; }
  }, true);
  document.addEventListener('change', async (ev) => {
    const t = ev.target; if (!t || !t.id && !t.dataset) return;
    if (t.id === 'e-from' || t.id === 'e-to' || t.id === 'e-cat') { const ef = efState(); keepTyped(); if (t.id === 'e-from') { ef.from = t.value; ef.cat = ''; } else if (t.id === 'e-to') { ef.to = t.value; ef.cat = ''; } else ef.cat = t.value; render(); return; }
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
    if (act === 'e-count') { ev.stopImmediatePropagation(); keepTyped(); efState().counts = v; render(); return; }
    if (act === 'entry-edit') { ev.stopImmediatePropagation(); openEdit('live', v); return; }
    if (act === 'xf-edit') { ev.stopImmediatePropagation(); openEdit('live', v); return; }
    if (act === 'pi-edit') { ev.stopImmediatePropagation(); openEdit('pi', v); return; }
    if (act === 'sheet-close') { if (ui.pre && ui.pre.edit) ui.ef = null; ui.pre = null; }
  }, true);
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-cat-del]'); if (!b) return; const n = b.dataset.catDel; const x = (S.cfg.cats || []).find((c) => c.name === n); if (!x) return;
    if (ui.armed !== 'cat-' + n) { ui.armed = 'cat-' + n; render(); return; } ui.armed = null;
    const to = x.group === 'in' ? 'Other income & refunds' : 'Other spending'; const used = usedCat(n); const undo = snap('model');
    await recatEverywhere(n, to); S.cfg.cats = S.cfg.cats.filter((c) => c.name !== n); persist('model'); changed(); toast(used ? `Deleted ${n}; its lines moved to ${to}` : `Deleted ${n}`, used ? undefined : undo);
  });
