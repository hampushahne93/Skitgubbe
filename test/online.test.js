import assert from 'assert'; import { spawn } from 'child_process'; import WebSocket from 'ws'; import * as R from '../server/rules.js';
const PORT = 3996, srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, FAST: 1500 }, stdio: 'inherit' }); await new Promise(r => setTimeout(r, 900)); process.on('exit', () => srv.kill());
const seen = {}, hit = k => seen[k] = (seen[k] || 0) + 1;
const all = []; const mk = name => new Promise(res => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`), c = { name, ws, S: null }; all.push(c); c.send = o => ws.send(JSON.stringify(o)); ws.on('open', () => res(c));
  ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'you') Object.assign(c, { token: m.token, code: m.code }); if (m.t === 'error') c.err = m; if (m.t !== 'state') return; const p = c.S; c.S = m; if (m.me < 0 || m.phase === 'lobby') return; assert.equal(m.hand.length, m.seats[m.me].count); if (c.watch) check(m, p); move(c, m); if (m.phase === 'score') { if (c.watch && m.ev?.k === 'score') c.games = (c.games || 0) + 1; c.send({ t: 'ready' }); } }); });
const until = async (f, ms = 90000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) { console.log(seen); throw Error('timeout ' + f); }; await new Promise(r => setTimeout(r, 3)); } };

const me0 = m => m.seats[m.me]; let turns = 0; const lens = [];
function move(c, m) {
  if (m.phase === 'swap' && !m.seats[m.me].ready) { if (!c.did) { c.did = 1; const h = m.hand[0]; for (const x of m.hand) { const k = me0(m).up.findIndex(u => R.rank(u[0]) === R.rank(x)); if (k >= 0) { c.send({ t: 'exch', card: x, slot: k }); hit('stapla'); } } if (Math.random() < .5) c.send({ t: 'exch', card: h, slot: 1 }); c.send({ t: 'exch', card: 999, slot: 1 }); c.send({ t: 'ready' }); } } else c.did = 0;
  if (m.phase !== 'play' || m.turn !== m.me) return; const me = m.seats[m.me], ks = Object.keys(m.opts).map(Number); const own = { hand: m.hand, up: me.up, down: me.down.map(x => x ? 1 : null) };
  if (me.src === 'down') { hit('dold'); return c.send({ t: 'down', slot: me.down.indexOf(true) }); } if (m.stuck) { assert(!ks.length); c.send({ t: 'play', cards: [R.cardsOf(own)[0]] }); hit('fast'); return c.send({ t: m.stock && Math.random() < .8 ? 'chance' : 'take' }); }
  assert(ks.length); const r = Math.random() < .2 ? ks[Math.random() * ks.length | 0] : ks.sort((a, b) => a - b)[0], cs = R.cardsOf(own).filter(x => R.rank(x) === r).slice(0, m.opts[r]); if (m.chance) { assert(ks.every(R.special)); hit('spara'); if (Math.random() < .5) return c.send({ t: 'chance' }); } else c.send({ t: 'chance' }); c.send({ t: 'take' }); c.send({ t: 'play', cards: cs }); hit(me.src);
}
function check(m, p) {
  const e = m.ev, n = m.seats.reduce((s, x) => s + x.count + x.up.flat().length + x.down.filter(Boolean).length, m.stock + m.burned + m.pile.length + (m.shown != null ? 1 : 0)); assert.equal(n, 52, 'alla kort finns kvar ' + JSON.stringify(e)); for (const s of m.seats) for (const u of s.up) assert(u.length <= 4 && u.every(c => R.rank(c) === R.rank(u[0])), 'bara lika i en stapel'); if (!e) return; hit(e.k); if (e.k === 'play' && e.src === 'up' && e.cards.length > 1) hit('stapelspel'); if (e.k === 'play' && e.cards.length === 4) hit('fyrpåengång');
  if (e.k === 'deal') { if (turns) lens.push(turns); turns = 0; } if (m.turn != null && m.turn !== p?.turn) turns++;
  if (e.k === 'chance' || e.k === 'deal') c2.two = null;
  if (e.k === 'play') { const r = R.rank(e.cards[0]); if (R.special(r)) assert(R.left({ hand: Array(m.seats[e.seat].count).fill(1), up: m.seats[e.seat].up, down: m.seats[e.seat].down.map(x => x ? 1 : null) }) || p.free, 'inte ut på 2 eller 10'); if (r === 2) c2.two = e.seat; else c2.two = null; const b = m.pile.slice(0, -e.cards.length); assert(R.fits(r, b)); }
  if (e.k === 'flip') { assert.equal(m.pile.length, 0); hit(e.four ? 'fyra' : 'tia'); } if (m.turn != null && c2.two != null && e.k === 'again') { assert.equal(m.turn, c2.two, '2:an: samma lägger igen'); hit('tvåa'); }
  if (m.phase === 'score') { assert.equal(m.seats.filter(s => s.place).length, m.seats.length); assert.equal(m.seats[m.loser].place, m.seats.length); }
} const c2 = {};
try {
  const a = await mk('Hampus'); a.watch = true; a.send({ t: 'create', name: 'Hampus', char: 'm1', size: 4, level: 'normal' }); await until(() => a.S);
  const b = await mk('Kalle'); b.send({ t: 'join', name: 'Kalle', char: 'm3', code: a.code.toLowerCase() }); await until(() => a.S.seats.length === 2);
  const x = await mk('Fel'); x.send({ t: 'join', name: 'x', code: 'NOPE1' }); await until(() => x.err); x.ws.close();
  b.send({ t: 'start' }); await new Promise(r => setTimeout(r, 50)); assert.equal(a.S.phase, 'lobby', 'bara värden startar'); a.send({ t: 'start' }); await until(() => a.S.phase === 'play');
  const e = await mk('Lisa'); e.send({ t: 'join', name: 'Lisa', char: 'f1', code: a.code }); await until(() => e.S?.me >= 0); assert.equal(e.S.seats.length, 4); console.log('Lisa hoppade in mitt i giv', e.S.round + 1);
  const seat = a.S.seats.findIndex(s => s.name === 'Kalle'); b.ws.close(); await until(() => a.S.seats[seat].bot); const b2 = await mk('Kalle'); b2.send({ t: 'join', name: 'Kalle', char: 'm3', code: a.code, token: b.token }); await until(() => b2.S); assert.equal(b2.S.me, seat, 'fick tillbaka sin plats');
  await until(() => a.games >= 12); console.log('12 givar klara', seen); assert.equal(a.S.seats.length, 4); a.watch = false; a.send({ t: 'leave' });
  for (const size of [2, 3, 5]) for (const level of ['easy', 'normal', 'hard']) { const s = await mk('Solo'); s.watch = true; s.send({ t: 'create', solo: true, size, level, name: 'Solo' }); await until(() => s.games >= 4); s.send({ t: 'leave' }); s.ws.close(); } console.log('solo klart', seen); console.log('turer per giv: snitt', Math.round(lens.reduce((a, b) => a + b, 0) / lens.length), 'max', Math.max(...lens)); assert(seen.fyra && seen.tia && seen['tvåa'] && seen.dold && seen.take && seen.out && seen.stapla && seen.spara && seen.stapelspel);
} finally { srv.kill(); } process.exit(0);
