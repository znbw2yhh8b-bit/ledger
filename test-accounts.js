// made-up data; run: node test-accounts.js
const assert = require('assert'), A = require('./accounts.js');
const ctx = { live: { x: { id: 'x', xfer: true, from: 'sg', to: 'ld', amt: 100, date: '2026-01-10' } }, stmts: {}, keyOf: (s) => s.key, txs: [] };
const d = (k) => A.delta(k, '2026-01-01', '2026-01-31', ctx);
assert.strictEqual(d('sg') + d('ld'), 0);
ctx.stmts = { s: { key: 'sg', from: '2026-01-01', to: '2026-01-31' } };
assert.strictEqual(d('sg'), 0); assert.strictEqual(d('ld'), 100);
const a = A.account({ key: 'z', tier: 'savings', balance: 5 }); A.account(a); assert.strictEqual(a.kind, 'savings'); assert.strictEqual(a.balance, 5);
assert.strictEqual(A.movements(ctx.live, {})[0].to, 'ld');
console.log('ok');
