// Bordet: platser, inhopp, tappad kontakt, bottar och chatt. Själva spelet ligger i room.js
import { randomBytes } from 'crypto';
export const CHARS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6'];
const BOTS = { m1: 'Robban', m2: 'Göran', m3: 'Malik', m4: 'Lennart', m5: 'Micke', m6: 'Sam', f1: 'Sanna', f2: 'Jessica', f3: 'Tove', f4: 'Annika', f5: 'Linnea', f6: 'Nadia' };
export const FAST = +process.env.FAST || 1, T = ms => ms / FAST;
export const pick = a => a[Math.floor(Math.random() * a.length)];
const id = () => randomBytes(12).toString('hex'), LEVELS = ['easy', 'normal', 'hard'];

export class Base { // underklassen har: MAX, fresh(), deal(), auto(i), pub(), priv(i), act(i, m)
  constructor(code, opts, onEmpty) {
    Object.assign(this, { code, onEmpty, solo: !!opts.solo, level: LEVELS.includes(opts.level) ? opts.level : 'normal', size: Math.min(this.MAX, Math.max(2, opts.size | 0 || 4)) });
    this.seats = []; this.waiting = []; this.phase = 'lobby'; this.host = null; this.timers = {}; this.seq = 0; this.round = -1; this.turn = null; this.touch();
  }
  touch() { this.last = Date.now(); }
  humans() { return this.seats.filter(s => !s.bot && s.ws); }
  later(name, ms, fn) { clearTimeout(this.timers[name]); this.timers[name] = setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, ms); }
  stop() { for (const k in this.timers) clearTimeout(this.timers[k]); }
  newBot() {
    const used = new Set(this.seats.map(s => s.char)), ch = pick(CHARS.filter(c => !used.has(c))) ?? pick(CHARS);
    return { token: id(), pid: id().slice(0, 8), name: BOTS[ch], char: ch, bot: true, score: 0, ...this.fresh() };
  }
  // En ny spelare: egen gammal plats → ledig plats → ta över en bot → ny stol nästa giv
  join(ws, { name, char, token }) {
    this.touch(); let p = [...this.seats, ...this.waiting].find(s => s.token === token);
    if (p) { if (p.ws && p.ws !== ws) { p.ws.room = null; p.ws.close(4001, 'annan flik'); } p.ws = ws; p.bot = false; p.name = name; if (this.phase === 'lobby') p.char = char; clearTimeout(p.grace); }
    else {
      p = { token: id(), pid: id().slice(0, 8), name, char, bot: false, ws, score: 0, ...this.fresh() };
      const bot = this.seats.findIndex(s => s.bot);
      if (this.phase === 'lobby') { if (this.seats.length >= this.MAX) return null; this.seats.push(p); this.size = Math.max(this.size, this.seats.length); }
      else if (bot >= 0) { const b = this.seats[bot]; for (const k in this.fresh()) p[k] = b[k]; p.score = b.score; p.took = b.name; this.seats[bot] = p; }
      else if (this.seats.length + this.waiting.length < this.MAX) this.waiting.push(p);
      else return null;
    }
    if (!this.host || !this.humanById(this.host)) this.host = p.pid;
    ws.room = this; ws.player = p; this.send(p, { t: 'you', token: p.token, pid: p.pid, code: this.code });
    this.push({ k: 'join', name: p.name, took: p.took }); p.took = null;
    const i = this.seats.indexOf(p); if (i >= 0 && i === this.turn) this.askTurn();
    return p;
  }
  humanById(pid) { return [...this.seats, ...this.waiting].find(s => s.pid === pid && !s.bot && s.ws); }
  leave(p, forGood) {
    p.ws = null; this.touch();
    const w = this.waiting.indexOf(p); if (w >= 0) this.waiting.splice(w, 1);
    else if (this.phase === 'lobby') { const go = () => { const i = this.seats.indexOf(p); if (i >= 0 && !p.ws) { this.seats.splice(i, 1); this.fixHost(); this.push(); } }; if (forGood) go(); else p.grace = setTimeout(go, T(20000)); }
    else if (forGood) this.toBot(p); else p.grace = setTimeout(() => { if (!p.ws) this.toBot(p); }, T(25000));
    this.fixHost(); this.push({ k: 'leave', name: p.name });
    if (!this.humans().length && !this.waiting.some(x => x.ws)) this.later('empty', T(forGood && this.solo ? 1000 : 10 * 60000), () => { if (!this.humans().length) { this.stop(); this.onEmpty(this); } });
  }
  toBot(p) { const i = this.seats.indexOf(p); if (i < 0) return; p.bot = true; if (this.phase === 'score') this.checkReady(); else if (i === this.turn) this.askTurn(); else { this.becameBot?.(i); this.push(); } this.fixHost(); }
  fixHost() { if (!this.humanById(this.host)) this.host = this.humans()[0]?.pid ?? null; }

  start(pid) {
    if (pid !== this.host || this.phase !== 'lobby') return;
    this.seats = this.seats.filter(s => s.bot || s.ws); this.takeWaiting();
    while (this.seats.length < this.size) this.seats.push(this.newBot());
    for (const s of this.seats) s.score = 0;
    this.round = -1; this.dealer = Math.floor(Math.random() * this.seats.length); this.nextRound();
  }
  takeWaiting() { for (const w of this.waiting) if (this.seats.length < this.MAX) this.seats.push(w); this.waiting = []; }
  config(pid, { size, level }) {
    if (pid !== this.host || this.phase !== 'lobby') return;
    if (size) this.size = Math.min(this.MAX, Math.max(2, this.seats.length, size | 0));
    if (LEVELS.includes(level)) this.level = level; this.push();
  }
  nextRound() {
    this.stop(); this.round++; this.takeWaiting(); this.size = this.seats.length; if (this.round) this.dealer = (this.dealer + 1) % this.size;
    for (const s of this.seats) Object.assign(s, this.fresh(), { ready: false }); this.hush(); this.deal();
  }
  w(ms) { return T(ms); }
  after(i) { return (i + 1) % this.seats.length; }
  hush() { this.turn = null; this.deadline = null; clearTimeout(this.timers.turn); }
  // Vems tur? Bottar tänker en stund, och den som somnat vid bordet får hjälp
  askTurn(ev) {
    const me = this.turn, s = this.seats[me]; this.deadline = null; clearTimeout(this.timers.turn); const go = () => { if (this.turn === me) this.auto(me); };
    if (s.bot) this.later('turn', this.w(1000 + Math.random() * 1000), go);
    else if (!this.solo) { const ms = s.ws ? 60000 : 9000; this.deadline = Date.now() + ms; this.later('turn', T(ms), go); }
    this.push(ev);
  }
  endRound(ev) { this.hush(); this.phase = 'score'; for (const s of this.seats) s.ready = false; this.push({ k: 'score', ...ev }); this.later('go', T(this.solo ? 20 * 60000 : 45000), () => this.nextRound()); }
  ready(p) { if (this.phase !== 'score' || this.seats.indexOf(p) < 0) return; p.ready = true; this.checkReady(); }
  checkReady() { if (this.seats.every(s => s.bot || !s.ws || s.ready)) this.nextRound(); else this.push(); }
  toLobby(pid) { if (pid !== this.host || this.phase !== 'score' || this.solo) return; this.stop(); this.seats = this.seats.filter(s => !s.bot && s.ws); this.takeWaiting(); this.hush(); this.phase = 'lobby'; this.push(); }

  handle(p, m) {
    switch (m.t) {
      case 'config': return this.config(p.pid, m);
      case 'start': return this.start(p.pid);
      case 'lobby': return this.toLobby(p.pid);
      case 'ready': if (this.phase === 'score') return this.ready(p); break;
      case 'say': { const now = Date.now(); if (now - (p.said || 0) < 500) return; p.said = now; const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 140); if (text) for (const q of [...this.seats, ...this.waiting]) this.send(q, { t: 'say', pid: p.pid, name: p.name, text }); return; }
      case 'leave': { const ws = p.ws; if (ws) ws.room = null; return this.leave(p, true); }
    }
    const i = this.seats.indexOf(p); if (i >= 0) { this.touch(); this.act(i, m); }
  }
  send(p, o) { if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(o)); }
  push(ev) {
    this.seq++; const live = this.phase !== 'lobby', base = {
      t: 'state', seq: this.seq, ev: ev ?? null, code: this.code, solo: this.solo, phase: this.phase, host: this.host, size: this.size, level: this.level, round: this.round, dealer: this.dealer ?? null, turn: this.turn, left: this.deadline ? this.deadline - Date.now() : null, ...(live ? this.pub() : {}),
      seats: this.seats.map((s, i) => ({ pid: s.pid, name: s.name, char: s.char, bot: s.bot, on: !!s.ws || s.bot, score: s.score, ready: !!s.ready, count: s.hand.length, ...(live ? this.seat(s, i) : {}) })), waiting: this.waiting.map(s => s.name)
    };
    for (const p of [...this.seats, ...this.waiting]) if (p.ws) { const i = this.seats.indexOf(p); this.send(p, { ...base, me: i, hand: i >= 0 && live ? p.hand : [], ...(i >= 0 && live ? this.priv(i) : {}) }); }
  }
}
