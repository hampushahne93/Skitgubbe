import { h, snd, get, put, RANK, SYM } from './main.js'; import { rank, special, source } from '../server/rules.js';
const PL = { 2: 'tvåor', 3: 'treor', 4: 'fyror', 5: 'femmor', 6: 'sexor', 7: 'sjuor', 8: 'åttor', 9: 'nior', 10: 'tior', 11: 'knektar', 12: 'damer', 13: 'kungar', 14: 'äss' }, ONE = { 2: 'en tvåa', 3: 'en trea', 4: 'en fyra', 5: 'en femma', 6: 'en sexa', 7: 'en sjua', 8: 'en åtta', 9: 'en nia', 10: 'en tia', 11: 'en knekt', 12: 'en dam', 13: 'en kung', 14: 'ett äss' };
const some = (n, r) => n === 1 ? ONE[r] : `${n} ${PL[r]}`, plc = p => p <= 2 ? `${p}:a` : `${p}:e`, name = c => RANK[c % 13] + SYM[Math.floor(c / 13)];
const mk = A => A.scene.marked, mine = S => S.phase === 'play' && S.turn === S.me && S.me >= 0; let sent = -1;
const play = (A, cards) => { sent = A.S.seq; mk(A).clear(); A.send({ t: 'play', cards }); A.render(); };
const why = (A, r) => { const S = A.S, t = S.pile.at(-1); A.toast(t == null || special(r) ? 'Du får inte gå ut på en 2:a eller 10:a' : `Lägg ${RANK[t % 13]} eller högre, eller en 2:a eller 10:a`); snd.play('fail'); };
const dim = (A, m) => { const me = m.phase === 'play' && m.turn === m.me && m.me >= 0 && !m.stuck && m.seats[m.me].src !== 'down'; A.scene.okCard = m.phase === 'swap' ? c => !mk(A).size || mk(A).has(c) : me ? c => (m.opts[rank(c)] || 0) > 0 : null; };
function press(A, c, touch) { // ett kort på handen, eller ett öppet när handen är slut
  const S = A.S, M = mk(A), r = rank(c), have = (S.hand.length ? S.hand : S.seats[S.me].up.flat()).filter(x => rank(x) === r);
  if (mine(S) && sent !== S.seq) { const max = S.opts[r] || 0; if (!max) { M.clear(); A.render(); return why(A, r); } if (max === 1 && have.length === 1 && (!touch || M.has(c))) return play(A, [c]); }
  if (M.has(c)) M.delete(c); else { if ([...M].some(x => rank(x) !== r)) M.clear(); M.add(c); } snd.play('card'); A.render();
}
const chance = A => { sent = A.S.seq; mk(A).clear(); A.send({ t: 'chance' }); A.render(); };
function stack(A, u) { // en hög med lika kort: första trycket väljer hela, andra lägger den
  const S = A.S, M = mk(A), r = rank(u[0]), my = mine(S) && sent !== S.seq, max = my ? S.opts[r] || 0 : u.length; if (!max) { M.clear(); A.render(); return why(A, r); }
  const all = u.slice(-max); if (my && M.size === all.length && all.every(c => M.has(c))) return play(A, all); M.clear(); for (const c of all) M.add(c); snd.play('card'); A.render();
}
export default {
  id: 'vandtia', title: 'Vändtia', max: 5, phrases: ['Haha!', 'Skitgubbe!', 'Oj oj oj', 'Snyggt!'],
  demo: { seat: i => ({ count: [3, 4, 3, 6][i], up: [[[12], [0], [24]], [[8], [50], [11]], [[25], [38], [13]], [[21], [37], [49]]][i], down: [true, true, true] }), state: { phase: 'play', stock: 9, burned: 6, shown: null, pile: [2, 17, 31, 45, 20], cards: 3 } },
  rules: `<p><b>Målet:</b> bli av med alla dina kort. Den som sist sitter kvar med kort blir skitgubbe.</p><p><b>Så börjar det:</b> alla får tre dolda kort på bordet, tre öppna ovanpå och tre på handen. Innan ni börjar får du byta mellan handen och dina öppna kort.</p><p><b>Stapla lika:</b> har du samma valör på handen som ett av dina öppna kort får du lägga det ovanpå, upp till fyra, och dra ett nytt. Fyra lika på en gång vänder bort högen, precis som en 10:a.</p><p> Den som har lägst kort på handen börjar.</p><p><b>Din tur:</b> lägg ett kort som är lika högt eller högre än det som ligger överst. Du får lägga flera av samma valör på en gång. Sedan fyller du på så att du har tre kort på handen. Ess är högst.</p><p><b>2:an</b> går på allt. Du lägger direkt en gång till, och då går vad som helst.</p><p><b>10:an</b> går på allt och vänder bort högen. Du lägger igen.</p><p><b>Fyra lika i rad</b> vänder också bort högen, och du lägger igen.</p><p><b>Kan du inte lägga</b> får du chansa med översta kortet i draghögen. Det får du också om du bara har en 2:a eller 10:a som går och vill spara den. Går inte det heller tar du upp hela högen. Du kan också ta upp den direkt.</p><p><b>Slutet:</b> när draghögen och handen är slut spelar du dina öppna kort. Sist kommer de dolda, som du vänder ett i taget på chans.</p><p><b>Sista kortet:</b> du får inte gå ut på en 2:a eller 10:a.</p><p><b>Förval:</b> medan du väntar kan du trycka på det du vill lägga. Det läggs så fort det är din tur, om det går.</p>`,
  clock: S => S.phase === 'swap',
  card(A, c, touch) {
    const S = A.S, M = mk(A); if (S.phase === 'swap') { if (S.seats[S.me].ready) return; const was = M.has(c); M.clear(); if (!was) M.add(c); snd.play('card'); return A.render(); }
    if (S.phase !== 'play' || S.seats[S.me].place || S.stuck) return; press(A, c, touch);
  },
  target(A, t, touch) {
    const S = A.S, m = S.seats[S.me]; if (!m) return; if (S.phase === 'swap' && t.type === 'up' && !m.ready) { const c = [...mk(A)][0]; if (c == null) return A.toast('Tryck först på ett kort på handen'); mk(A).clear(); return A.send({ t: 'exch', card: c, slot: t.slot }); }
    if (t.type === 'stock') return S.chance && sent !== S.seq && chance(A);
    if (S.phase !== 'play' || S.hand.length) return; if (t.type === 'up' && !S.stuck && m.up[t.slot].length > 1) stack(A, m.up[t.slot]); else if (t.type === 'up' && !S.stuck) press(A, t.card, touch); else if (t.type === 'down' && mine(S) && m.src === 'down') A.send({ t: 'down', slot: t.slot });
  },
  state(A, m) {
    if (m.me < 0) return; dim(A, m); const M = mk(A), e = m.ev?.k; if (e === 'deal' || e === 'begin' || m.phase === 'score' || m.seats[m.me].place) M.clear();
    if (mine(m) && M.size && sent !== m.seq) { // förval
      const c = [...M], r = rank(c[0]), own = { hand: m.hand, up: m.seats[m.me].up, down: [] }, have = source(own) === 'hand' ? m.hand : own.up.flat(); if (m.stuck || !c.every(x => have.includes(x)) || !(m.opts[r] >= c.length)) { M.clear(); if (!m.stuck) A.toast('Det du valde går inte att lägga nu', 2600); }
      else setTimeout(() => { if (A.S === m && M.size && c.every(x => M.has(x))) play(A, c); }, 500); }
  },
  event(A, m, e) {
    const say = (i, t) => { if (i !== m.me) A.bubble(m.seats[i].pid, t); };
    if (e.k === 'chance') { say(e.seat, e.ok ? 'Puh, den gick!' : 'Nej!'); } if (e.k === 'take') say(e.seat, e.n > 8 ? 'Suck, hela högen' : 'Jag tar upp');
    if (e.k === 'flip') say(e.seat, e.four ? 'Fyra lika, vänd!' : 'Vänd!'); if (e.k === 'pass') say(e.seat, 'Jag står över'); if (e.k === 'out') { say(e.seat, 'Jag är klar!'); snd.play('win'); }
  },
  own: (A, m) => m.place && A.S.loser === A.S.me ? ['Skitgubbe', 'Bättre lycka nästa gång'] : m.place ? ['Klar!', `Du kom ${plc(m.place)}`] : [`${m.total} kort`, m.src === 'hand' ? `${m.count} på handen` : m.src === 'up' ? 'Nu dina öppna kort' : 'Nu dina dolda kort'],
  status: ({ S }) => S.phase === 'swap' ? 'Byt kort' : S.stock ? `${S.stock} kort i draghögen` : 'Draghögen är slut',
  tag: ({ S }, s, i) => S.phase === 'swap' ? (s.ready ? 'Redo' : 'Byter kort') : s.place ? (S.loser === i ? 'Skitgubbe' : `Klar, ${plc(s.place)}`) : s.src === 'hand' ? `${s.count} på handen` : `${s.total} kort kvar`,
  middle(A, my) {
    const S = A.S, m = S.seats[S.me], e = S.ev, M = mk(A), n = A.name;
    if (S.phase === 'swap') return m.ready ? h('div.say', null, 'Väntar på att de andra byter klart') : h('div.bid.swap', null, h('div', null, h('h3', null, M.size ? 'Välj ett av dina öppna kort' : 'Byt om du vill'), h('p', null, M.size ? 'Samma valör läggs ovanpå, annars byter de plats' : 'Lika kort kan läggas på varandra, upp till fyra')), h('button.btn.pri', { onclick: () => { M.clear(); A.send({ t: 'ready' }); } }, 'Jag är klar'));
    if (m.place) return h('div.say', null, S.turn != null ? `Du är klar! ${n(S.turn)} spelar` : 'Du är klar!');
    if (my && sent !== S.seq) {
      if (S.stuck) return h('div.bid.swap', null, h('div', null, h('h3', null, 'Du kan inte lägga'), h('p', null, S.stock ? 'Vänd översta kortet i draghögen?' : 'Draghögen är slut')), h('button.btn' + (S.stock ? '' : '.pri'), { onclick: () => A.send({ t: 'take' }) }, `Ta upp ${S.pile.length} kort`), S.stock > 0 && h('button.btn.pri', { onclick: () => chance(A) }, 'Chansa'));
      if (m.src === 'down') return h('div.say.me', null, 'Vänd ett av dina dolda kort');
      if (M.size) { const c = [...M], r = rank(c[0]), all = (S.hand.length ? S.hand : m.up.flat()).filter(x => rank(x) === r).slice(0, S.opts[r]); return h('div.btns.lay', null, h('button.btn.pri', { disabled: c.length > S.opts[r], onclick: () => play(A, c) }, `Lägg ${some(c.length, r)}`), all.length > c.length && h('button.btn.dark', { onclick: () => play(A, all) }, `Lägg alla ${all.length}`), all.length === c.length && c.length > 1 && h('button.btn.dark', { onclick: () => play(A, [c.at(-1)]) }, 'Bara en')); }
      if (S.chance) return h('div.bid.swap', null, h('div', null, h('h3', null, 'Bara 2:an eller 10:an går'.replace(...(S.opts[2] && S.opts[10] ? ['', ''] : S.opts[2] ? [' eller 10:an', ''] : ['2:an eller ', '']))), h('p', null, 'Lägg den, eller chansa på draghögen')), h('button.btn.pri', { onclick: () => chance(A) }, 'Chansa'));
      const t = S.pile.at(-1); return h('div.say.me', null, e?.k === 'again' && rank(t ?? 0) === 2 && t != null ? 'Lägg ett kort till, vad som helst' : t == null ? 'Din tur, lägg vad du vill' : rank(t) === 2 ? 'Din tur, allt går' : rank(t) === 14 ? 'Din tur, lägg ett äss, en 2:a eller 10:a' : `Din tur, lägg ${RANK[t % 13]} eller högre`);
    }
    if (M.size) { const c = [...M]; return h('div.say', null, 'Förvalt: ', h('b', null, some(c.length, rank(c[0])))); }
    if (e?.k === 'begin') return h('div.say', null, e.seat === S.me ? 'Du har lägst kort och börjar' : `${n(e.seat)} har lägst kort och börjar`);
    if (e?.k === 'chance' && S.turn == null) return h('div.say', null, `${n(e.seat)} ${e.from === 'down' ? 'vände' : 'chansade och fick'} ${name(e.card)}${e.ok ? '' : ', det gick inte'}`);
    if (e?.k === 'flip' && S.turn == null) return h('div.say', null, e.four ? 'Fyra lika! Högen vänds' : 'Högen vänds'); if (e?.k === 'take' && S.turn == null) return h('div.say', null, `${n(e.seat)} tog upp ${e.n} kort`); if (e?.k === 'out') return h('div.say', null, `${n(e.seat)} är klar och kom ${plc(e.place)}`); if (e?.k === 'pass') return h('div.say', null, `${n(e.seat)} står över`);
    return S.turn != null && S.turn !== S.me && h('div.say', null, `${n(S.turn)} ska lägga`);
  },
  headline: ({ S }) => S.loser === S.me ? 'Du blev skitgubbe!' : S.seats[S.me]?.place === 1 ? 'Du vann!' : `${S.seats[S.loser].name} blev skitgubbe`,
  result: ({ S }) => S.seats.map((s, i) => ({ i, p: s.place, top: s.place === 1, sub: s.score ? `Skitgubbe ${s.score} ${s.score === 1 ? 'gång' : 'gånger'}` : 'Aldrig skitgubbe', right: i === S.loser ? 'Skitgubbe' : plc(s.place) })).sort((a, b) => a.p - b.p)
};
