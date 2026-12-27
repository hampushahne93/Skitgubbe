import { Base, T, CHARS } from './base.js'; import { MAX_SEATS, HAND, makeDeck, shuffle, sortHand, rank, suit, special, worth, fits, fourTop, source, left, cardsOf, options } from './rules.js'; import { botSwap, botPlay } from './bot.js';
export { CHARS };
const low = c => { const r = rank(c); return (special(r) ? 20 + r : r) * 4 + suit(c); }; // lägst kort börjar, lika avgörs av färg
export class Room extends Base {
  get MAX() { return MAX_SEATS; }
  fresh() { return { hand: [], up: [], down: [], place: 0 }; }
  deal() {
    const d = this.stock = shuffle(makeDeck()); this.pile = []; this.burned = 0; this.shown = null; this.outs = 0; this.laps = 0; this.loser = null; this.free = false; this.passes = 0;
    for (const s of this.seats) { s.down = d.splice(0, 3); s.up = d.splice(0, 3).map(c => [c]); s.hand = sortHand(d.splice(0, HAND)); }
    this.phase = 'deal'; this.push({ k: 'deal' });
    this.later('go', T(3300), () => { this.phase = 'swap'; this.seats.forEach((s, i) => s.bot && this.becameBot(i)); if (!this.solo) { this.deadline = Date.now() + 60000; this.later('turn', T(60000), () => { for (const s of this.seats) s.ready = true; this.begin(); }); } this.push(); });
  }
  // ---- byta mellan handen och de öppna korten, alla samtidigt
  becameBot(i) { if (this.phase !== 'swap' || this.seats[i].ready) return; this.later('bot' + i, T(1200 + Math.random() * 2600), () => { const s = this.seats[i]; if (this.phase !== 'swap' || s.ready || !s.bot) return; for (const [c, k] of botSwap(s.hand, s.up.map(u => u[0]), this.level)) this.exch(i, c, k); if (this.level !== 'easy') for (let n = 0; n < 9; n++) { const c = s.hand.find(c => worth(c) >= 11 && s.up.some(u => rank(u[0]) === rank(c))); if (c == null) break; this.exch(i, c, s.up.findIndex(u => rank(u[0]) === rank(c))); } this.isReady(i); }); }
  exch(i, card, k) { const s = this.seats[i], h = s.hand.indexOf(card); if (this.phase !== 'swap' || s.ready || h < 0 || ![0, 1, 2].includes(k)) return; const same = rank(card) === rank(s.up[k][0]); s.hand.splice(h, 1); if (same) s.up[k].push(card); else { s.hand.push(...s.up[k]); s.up[k] = [card]; } sortHand(s.hand); this.push({ k: 'exch', seat: i, slot: k, same }); if (same) this.refill(i); } // samma valör läggs ovanpå och man drar ett nytt, annars byter de plats
  isReady(i) { if (this.phase !== 'swap') return; this.seats[i].ready = true; if (this.seats.every(s => s.ready)) this.begin(); else this.push(); }
  begin() { if (this.phase !== 'swap') return; let b = 0; const m = this.seats.map(s => Math.min(...s.hand.map(low))); m.forEach((v, i) => { if (v < m[b]) b = i; }); this.hush(); this.phase = 'play'; this.push({ k: 'begin', seat: b }); this.later('go', T(1500), () => this.give(b)); }
  // ---- spelet
  // när alla människor är klara spelar bottarna färdigt fortare
  w(ms) { return T(this.seats.some(s => !s.bot && s.ws && !s.place) ? ms : ms / 3); }
  alive() { return this.seats.filter(s => !s.place).length; }
  next(i) { do i = this.after(i); while (this.seats[i].place); return i; }
  opts(i) { return options(this.seats[i], this.pile, this.free); }
  give(i, ev) {
    this.turn = i; const s = this.seats[i];
    if (!this.pile.length && source(s) !== 'down' && !Object.keys(this.opts(i)).length) { // bara en 2:a eller 10:a kvar och inget att ta upp: stå över
      this.hush(); if (++this.passes >= this.alive()) { this.free = true; this.turn = i; return this.askTurn(ev); } this.push({ k: 'pass', seat: i }); return this.later('go', this.w(1300), () => this.give(this.next(i))); }
    this.askTurn(ev);
  }
  act(i, m) {
    if (m.t === 'exch') return this.exch(i, m.card, m.slot); if (m.t === 'ready') return this.isReady(i); if (this.phase !== 'play' || i !== this.turn) return;
    if (m.t === 'play') this.doPlay(i, m.cards); else if (m.t === 'down') this.doDown(i, m.slot); else if (m.t === 'chance') this.doChance(i); else if (m.t === 'take') this.doTake(i);
  }
  doPlay(i, cards) {
    const s = this.seats[i], src = source(s); if (!Array.isArray(cards) || !cards.length || src === 'down' || new Set(cards).size !== cards.length) return; const have = cardsOf(s), r = rank(cards[0]);
    if (!cards.every(c => have.includes(c) && rank(c) === r) || !(cards.length <= (this.opts(i)[r] || 0))) return; this.hush(); this.passes = 0; this.free = false;
    if (src === 'hand') s.hand = s.hand.filter(c => !cards.includes(c)); else s.up = s.up.map(u => u.filter(c => !cards.includes(c)));
    this.pile.push(...cards); this.push({ k: 'play', seat: i, cards, src }); this.landed(i);
  }
  landed(i) {
    const s = this.seats[i], r = rank(this.pile.at(-1)), four = fourTop(this.pile);
    if (r === 10 || four) return this.later('go', this.w(1100), () => { this.burned += this.pile.length; this.pile = []; this.laps = 0; this.push({ k: 'flip', seat: i, four: four && r !== 10 }); this.later('go', this.w(1200), () => this.again(i)); });
    if (r === 2 && left(s)) return this.later('go', this.w(700), () => this.again(i));
    this.later('go', this.w(750), () => this.done(i));
  }
  // samma spelare lägger igen efter 2:a, 10:a och fyra lika
  again(i) { const s = this.seats[i]; if (!left(s)) return this.done(i); if (!s.hand.length && this.refill(i)) return this.later('go', this.w(600), () => this.give(i, { k: 'again', seat: i })); this.give(i, { k: 'again', seat: i }); }
  refill(i) { const s = this.seats[i], n = Math.min(HAND - s.hand.length, this.stock.length); if (n <= 0) return 0; s.hand.push(...this.stock.splice(-n)); sortHand(s.hand); this.push({ k: 'draw', seat: i, n }); return n; }
  done(i) {
    const s = this.seats[i], n = this.refill(i);
    if (!left(s)) { s.place = ++this.outs; this.laps = 0; this.push({ k: 'out', seat: i, place: s.place }); if (this.alive() === 1) { const l = this.loser = this.seats.findIndex(q => !q.place); this.seats[l].place = this.seats.length; this.seats[l].score++; return this.later('go', this.w(1600), () => this.endRound()); } return this.later('go', this.w(1400), () => this.give(this.next(i))); }
    this.later('go', this.w(n ? 450 : 50), () => this.give(this.next(i)));
  }
  stuck(i) { return source(this.seats[i]) !== 'down' && !Object.keys(this.opts(i)).length && this.pile.length > 0; }
  // ---- chansa: ett kort från draghögen, eller ett av de dolda i slutet
  // man får chansa när inget vanligt kort går, även om man har en 2:a eller 10:a att spara
  canChance(i) { return !!this.stock.length && !!this.pile.length && source(this.seats[i]) === 'hand' && rank(this.pile.at(-1)) !== 2 && Object.keys(this.opts(i)).every(r => special(+r)); }
  doChance(i) { if (!this.canChance(i)) return; this.show(i, this.stock.pop(), 'stock'); }
  doDown(i, k) { const s = this.seats[i]; if (source(s) !== 'down' || ![0, 1, 2].includes(k) || s.down[k] == null) return; const c = s.down[k]; s.down[k] = null; this.show(i, c, 'down', k); }
  show(i, c, from, slot) {
    this.hush(); this.passes = 0; const s = this.seats[i], ok = fits(rank(c), this.pile) && (left(s) > 0 || !special(rank(c)));
    if (ok) this.pile.push(c); else this.shown = c; this.push({ k: 'chance', seat: i, card: c, ok, from, slot });
    if (ok) return this.later('go', this.w(700), () => this.landed(i)); this.later('go', this.w(1900), () => { this.shown = null; this.pick(i, [c]); });
  }
  doTake(i) { if (this.stuck(i)) this.pick(i, []); }
  pick(i, extra) { this.hush(); const s = this.seats[i], n = this.pile.length + extra.length; s.hand.push(...this.pile, ...extra); sortHand(s.hand); this.pile = []; if (!this.stock.length) this.laps++; this.push({ k: 'take', seat: i, n }); this.later('go', this.w(1300), () => this.give(this.next(i))); }
  auto(i) {
    const s = this.seats[i]; if (source(s) === 'down') { const k = [0, 1, 2].filter(k => s.down[k] != null); return this.doDown(i, k[Math.random() * k.length | 0]); }
    if (this.stuck(i)) return this.stock.length ? this.doChance(i) : this.doTake(i);
    this.doPlay(i, botPlay({ me: s, pile: this.pile, stock: this.stock.length, next: left(this.seats[this.next(i)]), free: this.free, laps: Math.max(0, this.laps - 8) }, this.level));
  }
  pub() { return { pile: this.pile, stock: this.stock.length, burned: this.burned, shown: this.shown, loser: this.loser, cards: HAND }; }
  seat(s) { return { up: s.up, down: s.down.map(c => c != null), place: s.place, src: source(s), total: left(s) }; }
  priv(i) { const me = i === this.turn && this.phase === 'play'; return { opts: me ? this.opts(i) : {}, stuck: me && this.stuck(i), chance: me && this.canChance(i) }; }
}
