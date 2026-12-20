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
  function incomeForm() {
    const d = incomeDests(); const sel = ui.pito && ui.pito.includes(':') && [...d.cur, ...d.sav].some((x) => x[0] === ui.pito) ? ui.pito : incomeDestDefault(); ui.pito = sel;
    const cats = incCats(); const cat = cats.includes(ui.pcat) ? ui.pcat : cats[0] || 'Other income & refunds'; ui.pcat = cat;
    const opt = (l) => l.map(([v, n]) => `<option value="${esc(v)}" ${sel === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
    return `<form id="pi-form" class="qadd" autocomplete="off">
      <label class="q-amt"><span class="sr">Amount in euros</span><span class="q-eur">€</span><input id="pi-amt" class="inp num" inputmode="decimal" placeholder="0" required></label>
      <select id="pi-cat" class="sel inp" aria-label="Income category">${cats.map((c) => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select id="pi-to" class="sel inp" aria-label="Received in">${d.cur.length ? `<optgroup label="Current accounts and cash">${opt(d.cur)}</optgroup>` : ''}${d.sav.length ? `<optgroup label="Savings and investments">${opt(d.sav)}</optgroup>` : ''}</select>
      <input id="pi-name" class="inp" placeholder="What, e.g. Birthday gift" aria-label="What">
      <input id="pi-date" class="inp" type="date" value="${D.today}" aria-label="Date">
      <button class="btn q-go" type="submit">${icon('plus', 'sm')} Add</button>
    </form>`;
  }
  function moveForm(hand) {
    const from = hand.some((a) => a.key === ui.mvFrom) ? ui.mvFrom : hand[0].key; const to = hand.some((a) => a.key === ui.mvTo && a.key !== from) ? ui.mvTo : (hand.find((a) => a.key !== from) || hand[0]).key; ui.mvFrom = from; ui.mvTo = to;
    const o = (v) => hand.map((a) => `<option value="${a.key}" ${v === a.key ? 'selected' : ''}>${esc(acctNm(a))}</option>`).join('');
    const recent = Object.values(S.live || {}).filter((e) => e.hand && e.kind === 'move' && e.amt > 0).sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)).slice(0, 5);
    return `<form id="mv-form" class="qadd" autocomplete="off">
      <label class="q-amt"><span class="sr">Amount in euros</span><span class="q-eur">€</span><input id="mv-amt" class="inp num" inputmode="decimal" placeholder="0" required></label>
      <select id="mv-from" class="sel inp" aria-label="From">${o(from)}</select>
      <select id="mv-to" class="sel inp" aria-label="To">${o(to)}</select>
      <input id="mv-date" class="inp" type="date" value="${D.today}" aria-label="Date">
      <button class="btn q-go" type="submit">${icon('plus', 'sm')} Move</button>
    </form>${recent.length ? `<ul class="simple sm mt">${recent.map((e) => { const fr = S.cfg.accounts.find((a) => a.key === e.from); return `<li><span class="grow">${esc(fmtDate(e.date))}: ${esc(eur(e.amt, 2))} ${fr ? 'from ' + esc(acctNm(fr)) + ' ' : ''}to ${esc(acctNm(acct(e.acct)))}</span><button type="button" class="btn-x ${ui.armed === e.id ? 'armed' : ''}" data-act="live-del" data-v="${esc(e.id)}" aria-label="Delete this move">${ui.armed === e.id ? 'Delete?' : icon('x', 'sm')}</button></li>`; }).join('')}</ul>` : ''}`;
  }
  // an income entry. Bank account: stands in until a statement line of the same amount covers it. Hand account: stays. Savings or investments: paid straight in, as before.
  function addIncome({ amt, dest, cat, name, date }) {
    const [kind, key] = String(dest || '').includes(':') ? String(dest).split(/:(.*)/s) : ['in', dest]; const id = 'p' + Date.now().toString(36) + uid8().slice(0, 4);
    if (kind === 'in') { S.overrides.paidIn = S.overrides.paidIn || {}; S.overrides.paidIn[id] = { id, date, amt, to: key, name, cat, at: Date.now() }; persist('overrides'); changed(); return (PAID_TO_F().find(([k]) => k === key) || [0, ''])[1]; }
    const e = { id: 'l' + id, date, amt, cat, merchant: name, name, src: 'app', at: Date.now(), _q: true };
    if (kind === 'hand') { e.hand = true; e.acct = key; e.kind = 'income'; } else e.card = CARD_OF[key] || 'SG';
    S.live = S.live || {}; S.live[e.id] = e; writeLive(e); changed();
    return kind === 'hand' ? acctNm(acct(key)) : (acctNm(S.cfg.accounts.find((a) => a.key === String(key).toLowerCase()) || { name: key }));
  }
  function addMove({ amt, from, to, date }) {
    const pair = 'm' + Date.now().toString(36) + uid8().slice(0, 4); const mk = (acc, sign, other) => { const e = { id: 'l' + pair + (sign < 0 ? 'o' : 'i'), date, amt: sign * amt, cat: 'Between my accounts', merchant: 'Move', src: 'app', at: Date.now(), _q: true, hand: true, acct: acc, kind: 'move', pair, ...(sign > 0 ? { from: other } : {}) }; S.live = S.live || {}; S.live[e.id] = e; writeLive(e); };
    mk(from, -1, null); mk(to, 1, from); changed();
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
    if (f.id === 'mv-form') {
      ev.preventDefault(); ev.stopImmediatePropagation(); const a = num(document.getElementById('mv-amt').value); if (isNaN(a) || a <= 0) return toast('Type an amount');
      const from = document.getElementById('mv-from').value, to = document.getElementById('mv-to').value; if (from === to) return toast('Pick two different accounts');
      addMove({ amt: C.r2(a), from, to, date: document.getElementById('mv-date').value || todayISO() }); toast(`Moved ${eur(a, 2)} to ${acctNm(acct(to))}`); return;
    }
  }, true);
  document.addEventListener('change', async (ev) => {
    const t = ev.target; if (!t || !t.id && !t.dataset) return;
    if (t.id === 'pi-cat') { ui.pcat = t.value; return; }
    if (t.id === 'q-from') { ui.qfrom = t.value; return; }
    if (t.id === 'mv-from') { ui.mvFrom = t.value; render(); return; }
    if (t.id === 'mv-to') { ui.mvTo = t.value; return; }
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
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-cat-del]'); if (!b) return; const n = b.dataset.catDel; const x = (S.cfg.cats || []).find((c) => c.name === n); if (!x) return;
    if (ui.armed !== 'cat-' + n) { ui.armed = 'cat-' + n; render(); return; } ui.armed = null;
    const to = x.group === 'in' ? 'Other income & refunds' : 'Other spending'; const used = usedCat(n); const undo = snap('model');
    await recatEverywhere(n, to); S.cfg.cats = S.cfg.cats.filter((c) => c.name !== n); persist('model'); changed(); toast(used ? `Deleted ${n}; its lines moved to ${to}` : `Deleted ${n}`, used ? undefined : undo);
  });
