import assert from 'assert'; import * as R from '../server/rules.js'; import { botPlay, botSwap } from '../server/bot.js';
const K = (r, s = 0) => s * 13 + r - 2, N = [null, null, null]; // K(valör, färg)
assert(R.fits(7, [K(7)])); assert(!R.fits(6, [K(7)])); assert(R.fits(2, [K(14)])); assert(R.fits(10, [K(14)])); assert(R.fits(3, [K(14), K(2)])); assert(R.fits(3, []));
assert.deepEqual(R.options({ hand: [K(3), K(8), K(8, 1), K(2)], up: N, down: N }, [K(6)]), { 2: 1, 8: 2 });
assert.deepEqual(R.options({ hand: [K(2)], up: N, down: N }, [K(6)]), {}, 'inte ut på 2'); assert.deepEqual(R.options({ hand: [K(10), K(10, 1)], up: N, down: N }, [K(6)]), { 10: 1 }); assert.deepEqual(R.options({ hand: [K(2)], up: N, down: [5, null, null] }, [K(6)]), { 2: 1 }); assert.deepEqual(R.options({ hand: [K(2)], up: N, down: N }, [], true), { 2: 1 });
assert(R.fourTop([K(4), K(5), K(5, 1), K(5, 2), K(5, 3)])); assert(!R.fourTop([K(5), K(5, 1), K(5, 2)]));
assert.equal(R.source({ hand: [], up: N, down: [1, null, null] }), 'down'); assert.deepEqual(botPlay({ me: { hand: [K(5, 3), K(9)], up: N, down: N }, pile: [K(5), K(5, 1), K(5, 2)], stock: 5, next: 9 }, 'hard'), [K(5, 3)]);
{ const h = [K(10), K(14), K(2)], u = [K(3), K(4), K(13)], s = botSwap(h, u, 'hard'); for (const [c, k] of s) { const i = h.indexOf(c);[h[i], u[k]] = [u[k], h[i]]; } assert.deepEqual(u.map(R.rank).sort((a, b) => a - b), [2, 10, 14]); } console.log('Reglerna stämmer');
