// Boten ser sin egen hand, korten som ligger öppna och högen. Inget annat.
import { rank, special, worth, options, cardsOf } from './rules.js';
// Bästa korten ska ligga öppna till slutet
export function botSwap(hand, up, level) { if (level === 'easy' && Math.random() < .5) return []; const best = [...hand, ...up].sort((a, b) => worth(b) - worth(a)).slice(0, 3), out = []; const bring = best.filter(c => hand.includes(c)); up.forEach((c, k) => { if (!best.includes(c)) out.push([bring.pop(), k]); }); return out; }
// v: { me: {hand, up, down}, pile, stock, next: antal kort nästa spelare har kvar, free }
export function botPlay(v, level) {
  const o = options(v.me, v.pile, v.free), rs = Object.keys(o).map(Number); if (!rs.length) return null; const src = cardsOf(v.me), take = (r, n) => src.filter(c => rank(c) === r).slice(0, n);
  if (level === 'easy' && Math.random() < .45) { const r = rs[Math.random() * rs.length | 0]; return take(r, 1); }
  // går det runt i cirklar provar boten något nytt
  if (Math.random() < Math.min(.5, (v.laps || 0) * .04)) { const r = rs[Math.random() * rs.length | 0]; return take(r, 1 + Math.random() * o[r] | 0); }
  // gör klart fyra lika om det går
  const top = v.pile.length ? rank(v.pile.at(-1)) : 0; let same = 0; for (let i = v.pile.length - 1; i >= 0 && rank(v.pile[i]) === top; i--) same++;
  if (o[top] && same + o[top] >= 4) return take(top, 4 - same);
  const quad = rs.find(r => !special(r) && o[r] >= 4); if (quad && level !== 'easy') return take(quad, 4);
  const plain = rs.filter(r => !special(r)).sort((a, b) => a - b);
  if (!plain.length) { if (o[10] && (!o[2] || v.pile.length > (level === 'hard' ? 4 : 6))) return take(10, 1); return take(o[2] ? 2 : 10, 1); }
  if (level !== 'easy' && v.next <= 3 && Math.random() < .8) { const r = plain.at(-1); return take(r, 1); } // stoppa den som snart är klar
  const r = plain[0]; if (level === 'hard' && r === 14 && o[10] && v.pile.length > 7) return take(10, 1);
  return take(r, r >= 13 && v.stock ? 1 : o[r]);
}
