// Vändtia – regler. Ett kort är ett heltal: färg*13 + (valör-2). Färger: 0 spader, 1 hjärter, 2 klöver, 3 ruter
export const MAX_SEATS = 5, HAND = 3;
export const suit = c => Math.floor(c / 13), rank = c => (c % 13) + 2;
export const makeDeck = () => Array.from({ length: 52 }, (_, i) => i);
export function shuffle(a, rnd = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const special = r => r === 2 || r === 10;
// Hur bra är kortet att spara? 10 bäst, sedan 2, sedan ess och nedåt
export const worth = c => { const r = rank(c); return r === 10 ? 20 : r === 2 ? 19 : r; };
export const sortHand = h => h.sort((a, b) => worth(a) - worth(b) || suit(a) - suit(b));
// 2 och 10 går på allt. Annars lika eller högre. En ensam 2:a överst är lägst, så då går allt.
export const fits = (r, pile) => !pile.length || special(r) || r >= rank(pile.at(-1));
export const fourTop = pile => pile.length >= 4 && pile.slice(-4).every(c => rank(c) === rank(pile.at(-1)));
// Var spelar man ifrån? Handen först, sedan de öppna och sist de dolda
// up är tre högar: lika kort får ligga på varandra, upp till fyra
export const source = s => s.hand.length ? 'hand' : s.up.some(u => u.length) ? 'up' : s.down.some(c => c != null) ? 'down' : null;
export const left = s => s.hand.length + s.up.flat().length + s.down.filter(c => c != null).length;
export const cardsOf = s => s.hand.length ? s.hand : s.up.flat();
// Hur många av varje valör som får läggas nu: { valör: max }. Man får inte gå ut på en 2:a eller 10:a.
export function options(s, pile, free) {
  const o = {}; if (source(s) === 'down') return o; const n = left(s);
  for (const c of cardsOf(s)) { const r = rank(c); if (fits(r, pile)) o[r] = (o[r] || 0) + 1; }
  if (!free) for (const r of [2, 10]) if (o[r] === n && !--o[r]) delete o[r];
  return o;
}
