import { Stage, T, V, TOP, makeCard } from './stage.js'; import { source } from '../server/rules.js';
const PZ = -.2, SX = .19;
export class TableScene extends Stage {
  props() {
    const deck = (x, t) => { const m = makeCard(null); m.position.set(x, TOP + .004, PZ); m.rotation.set(Math.PI / 2, 0, t); m.visible = false; this.scene.add(m); return m; }; this.deck = deck(SX, .05); this.gone = deck(-SX, -.4); this.target(this.deck, { type: 'stock' });
    this.pileM = new Map(); this.ups = new Map(); this.downs = new Map(); this.landed = new Set();
  }
  get lower() { return this.S?.phase === 'swap' && this.marked.size > 0; } // handen glider ner när man väljer plats
  get lift() { return this.S.phase === 'swap' ? .005 : .026; } // valt kort får inte skymma de öppna när man byter
  get turnHead() { return false; }
  look(S) { return S.turn ?? S.ev?.seat ?? null; }
  spot(card, k) { return { p: V(((card * 37) % 11 - 5) * .0035, TOP + .004 + k * .0007, PZ + ((card * 23) % 9 - 4) * .003), r: [-Math.PI / 2, 0, ((card * 53) % 21 - 10) / 45], sc: 2.2 }; }
  // tre dolda på rad, med de öppna ovanpå lite närmare mitten så att man ser båda
  slot(seat, k, up, n = 0) { const s = this.slotOf(seat), own = seat === this.S.me, b = this.edge(s, (own ? .56 : .125) + (up ? .016 : 0) - n * (own ? .019 : .014)), f = this.dir(s), o = (k - 1) * (own ? .108 : .088) + (own ? 0 : .02) + (up ? .006 : 0); return { p: V(b.x - f.z * o, TOP + (up ? .0062 + n * .0009 : .0045), b.z + f.x * o), r: up ? [-Math.PI / 2, 0, s.ry + Math.PI] : [Math.PI / 2, 0, -s.ry - Math.PI], sc: own ? 1.5 : 1.25 }; }
  place(m, q) { m.position.copy(q.p); m.rotation.set(...q.r); m.scale.setScalar(q.sc); }
  clear() { for (const M of [this.pileM, this.ups, this.downs]) { for (const m of M.values()) this.scene.remove(m); M.clear(); } this.landed.clear(); }
  keepMark(c) { return this.S.seats[this.S.me]?.up?.flat().includes(c); }
  game(S, ev, prev) {
    const k = ev?.k; if (!prev || k === 'deal' || S.phase === 'lobby') this.clear(); if (S.phase === 'lobby') { this.deck.visible = this.gone.visible = false; this.targets = []; return; }
    this.heap(this.deck, S.stock); if (k !== 'flip') this.heap(this.gone, S.burned);
    if (k === 'deal') this.dealAll(S);
    else { // korten på bordet framför var och en
      S.seats.forEach((s, i) => { s.up?.forEach((u, j) => u.forEach((c, n) => { const key = i + ':' + j + ':' + c; if (this.ups.has(key)) return; const m = makeCard(c), q = this.slot(i, j, true, n); this.ups.set(key, m); this.scene.add(m); if (k === 'exch' && ev.seat === i) { this.fromHand(m, i, c); this.fly(m, q.p, q.r, .38, { arc: .08, scale: q.sc, done: () => this.on.sound('card') }); } else this.place(m, q); })); s.down?.forEach((d, j) => { const key = i + ':' + j; if (!d || this.downs.has(key)) return; const m = makeCard(null); this.place(m, this.slot(i, j)); this.scene.add(m); this.downs.set(key, m); }); });
      if (k === 'play') this.lay(S, ev); else if (k === 'chance') this.chance(S, ev); else if (k === 'flip') this.flip(S, ev); else if (k === 'take') this.take(S, ev); else if (k === 'draw') this.draw(S, ev);
      else if (k === 'exch' || !prev || ['swap', 'play', 'score'].includes(S.phase) && this.hand.length !== S.hand.length || this.hand.some(c => !S.hand.includes(c.id))) { this.setHand(S.hand, false); this.counts(S); } else if (k !== 'again') this.counts(S);
      for (const [M, f] of [[this.ups, 'up'], [this.downs, 'down']]) for (const [key, m] of M) { const [i, j, c] = key.split(':'), v = S.seats[i]?.[f]?.[j]; if (f === 'up' ? !v?.includes(+c) : !v) { this.scene.remove(m); M.delete(key); } }
      S.pile.forEach((c, n) => { if (this.pileM.has(c)) return; const m = makeCard(c); this.place(m, this.spot(c, n)); this.scene.add(m); this.pileM.set(c, m); this.landed.add(c); }); for (const [c, m] of this.pileM) if (!S.pile.includes(c) && S.shown !== c) { this.scene.remove(m); this.pileM.delete(c); this.landed.delete(c); }
    }
    this.targets = []; if (S.me >= 0) for (const M of [this.ups, this.downs]) for (const [key, m] of M) { const [i, j] = key.split(':').map(Number); if (i !== S.me) continue; const type = M === this.ups ? 'up' : 'down'; if (type === 'down' && S.seats[i].up[j].length) continue; if (!m.userData.hit) this.target(m, { type, slot: j, card: m.userData.card }); this.targets.push(m.userData.hit); } if (S.chance) this.targets.push(this.deck.userData.hit);
  }
  heap(m, n) { m.visible = n > 0; m.scale.set(1.3, 1.3, Math.max(1, n * 1.3)); }
  dealAll(S) {
    const n = S.seats.length, from = this.edge(this.slotOf(S.dealer), .22); let t = .2; const per = .9 / (n * 3);
    for (const up of [false, true]) for (let j = 0; j < 3; j++) for (let q = 0; q < n; q++) { const i = (S.dealer + 1 + q) % n, m = makeCard(up ? S.seats[i].up[j][0] : null), g = this.slot(i, j, up); m.position.set(from.x, TOP + .03, from.z); m.rotation.set(Math.PI / 2, 0, 0); m.visible = false; this.scene.add(m); (up ? this.ups : this.downs).set(i + ':' + j + (up ? ':' + S.seats[i].up[j][0] : ''), m); this.fly(m, g.p, g.r, .32, { arc: .06, scale: g.sc, delay: t, done: () => this.on.sound('deal') }); t += per; }
    this.dealHands(S, t, .7);
  }
  toPile(m, c, delay, sound = 'card') { const q = this.spot(c, this.S.pile.indexOf(c) < 0 ? this.S.pile.length : this.S.pile.indexOf(c)); this.scene.add(m); this.pileM.set(c, m); this.fly(m, q.p, q.r, .4, { arc: .07, scale: q.sc, delay, done: () => { this.landed.add(c); this.on.sound(sound); } }); return q.p; }
  lay(S, ev) {
    const { own, e } = this.handAt(ev.seat); ev.cards.forEach((c, i) => { let m = makeCard(c); if (ev.src === 'up') { for (const [key, u] of this.ups) if (u.userData.card === c && +key.split(':')[0] === ev.seat) { m = u; this.ups.delete(key); } } else this.fromHand(m, ev.seat, c); const p = this.toPile(m, c, (own ? 0 : .24) + i * .07); if (!i) e?.p?.play(p); });
    if (own) this.setHand(S.hand, false); this.setCount(ev.seat, S.seats[ev.seat].count);
  }
  chance(S, ev) {
    const c = ev.card, m = makeCard(c), { e } = this.handAt(ev.seat); if (ev.from === 'down') { const d = this.downs.get(ev.seat + ':' + ev.slot); if (d) { m.position.copy(d.position); m.quaternion.copy(d.quaternion); m.scale.copy(d.scale); this.scene.remove(d); this.downs.delete(ev.seat + ':' + ev.slot); } } else { m.position.copy(this.deck.position).setY(TOP + .03); m.rotation.copy(this.deck.rotation); m.scale.setScalar(1.3); }
    const p = this.toPile(m, c, .25); e?.p?.play(p); if (!ev.ok) this.wait(.8, () => this.on.sound('fail'));
  }
  flip(S, ev) { // vänd bort högen
    const l = [...this.pileM.values()]; this.pileM.clear(); this.landed.clear(); l.forEach((m, i) => this.fly(m, V(-SX, TOP + .01 + i * .0005, PZ), [Math.PI / 2, 0, -.4 + i * .02], .5, { arc: .14, scale: 1.3, delay: i * .012, done: () => { this.scene.remove(m); this.heap(this.gone, this.S.burned); } })); this.on.sound('trick'); this.wait(.35, () => this.on.sound('win')); this.handAt(ev.seat).e?.p?.play(V(0, TOP, PZ));
  }
  take(S, ev) {
    const { own, e, pos, rot } = this.handAt(ev.seat), l = [...this.pileM.values()]; this.pileM.clear(); this.landed.clear(); e?.p?.play(V(0, TOP, PZ)); l.forEach((m, i) => this.fly(m, pos, own ? [0, 0, 0] : rot, .45, { arc: .1, scale: 1, delay: .15 + Math.min(.4, i * .03), done: () => this.scene.remove(m) })); this.on.sound('trick');
    if (own) this.takeHand(S, .75); this.setCount(ev.seat, S.seats[ev.seat].count, .75); if (e?.p && !own && ev.n > 5) this.wait(.9, () => e.p.shrug());
  }
  draw(S, ev) { const { own, pos, rot } = this.handAt(ev.seat); for (let i = 0; i < ev.n; i++) { const m = makeCard(null); m.position.copy(this.deck.position).setY(TOP + .03); m.rotation.copy(this.deck.rotation); m.scale.setScalar(1.3); m.visible = false; this.scene.add(m); this.fly(m, pos, rot, .34, { arc: .08, delay: i * .1, done: () => { this.scene.remove(m); this.on.sound('deal'); } }); } if (own) this.takeHand(S, .36); this.setCount(ev.seat, S.seats[ev.seat].count, .36); }
  // markerade öppna kort lyfter lite
  frame(dt) { super.frame(dt); const S = this.S; if (!S || S.me < 0 || !S.seats[S.me]?.up) return; for (const [key, m] of this.ups) if (key.startsWith(S.me + ':') && !this.tw.some(w => w.t >= 0 && w.t < .5 && w.m === m)) { const j = +key.split(':')[1], q = this.slot(S.me, j, true, Math.max(0, S.seats[S.me].up[j].indexOf(m.userData.card))), y = q.p.y + (this.marked.has(m.userData.card) ? .035 : 0); if (Math.abs(m.position.x - q.p.x) < .001 && Math.abs(m.position.z - q.p.z) < .001) m.position.y += (y - m.position.y) * Math.min(1, dt * 14); } }
  marks() {
    const S = this.S, o = [], c = S.shown ?? S.pile?.at(-1), m = c != null && this.pileM.get(c); if (m && this.landed.has(c)) { let n = 0; if (S.shown == null) for (let i = S.pile.length - 1; i >= 0 && S.pile[i] % 13 === c % 13; i--) n++; const v = this.screen(m, -.1); o.push({ id: 'top' + c, card: c, n, ...v, cls: S.shown != null ? 'bad' : 'best' }); }
    if (S.stock && S.phase !== 'deal') { const v = this.screen(this.deck, .07); o.push({ id: 'stock', text: String(S.stock), ...v, cls: 'chip' }); }
    if (S.phase !== 'deal') for (const [key, u] of this.ups) { const [i, j] = key.split(':'), st = S.seats[i]?.up?.[j]; if (st?.at(-1) !== u.userData.card) continue; const v = this.screen(u, key.startsWith(S.me + ':') ? -.05 : 0); o.push({ id: 'u' + u.userData.card, card: u.userData.card, n: st.length, ...v, cls: 'tiny' }); } return o;
  }
}
