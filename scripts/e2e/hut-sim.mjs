// The rules of «Горный приют» without pictures: every told night can be solved with the furniture it is first played with, and so can 400 random ones.
//   node scripts/e2e/hut-sim.mjs
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error' });
const { solve, anyNight } = await v.ssrLoadModule('/src/chores/hut/sim.ts'), { NIGHTS, everyone, UPS, spotOf } = await v.ssrLoadModule('/src/chores/hut/data.ts');
let bad = 0;
for (const [i, n] of NIGHTS.entries()) for (const extra of [1, 3]) { const h = solve(everyone(n), [], extra); console.log(i + 1, n.id, 'extras', extra, h ? Object.entries(h.at).map(([a, b]) => `${a}@${spotOf(b).id}`).join(' ') : 'NO'); if (!h && extra === 3) bad++; }
const cast = {}; let worst = 0; for (let i = 0; i < 400; i++) { let r = i * 7919 + 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, up = UPS.filter(() => rnd() < 0.5), t = performance.now(), n = anyNight({}, up, i % 5 ? null : 'aida', rnd); worst = Math.max(worst, performance.now() - t); if (!solve(everyone(n), up)) bad++; if (new Set(everyone(n)).size !== everyone(n).length) bad++; for (const g of everyone(n)) cast[g] = (cast[g] ?? 0) + 1; }
console.log('random nights: cast', JSON.stringify(cast), 'worst ms', worst.toFixed(1)); await v.close(); if (bad) { console.error('unsolvable:', bad); process.exit(1); } console.log('OK');
