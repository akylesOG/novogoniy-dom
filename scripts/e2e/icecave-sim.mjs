// «Ледяная пещера» without a screen: every room is played by its known way on short and tall phones, mirrored too; 300 grown grottoes are proved.
//   node scripts/e2e/icecave-sim.mjs
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true, hmr: false }, logLevel: 'error', appType: 'custom' });
const { HALLS, growRoom, proves } = await v.ssrLoadModule('/src/chores/icecave/rooms.ts'); let bad = 0;
for (const h of HALLS) h.rooms.forEach((r, i) => { for (const H of [1210, 1400, 1560, 1640]) for (const f of [false, true]) if (!proves(r, H, f, (s) => { bad++; console.log(h.id, i, H, f ? 'mirrored' : '', s.slice(0, 700)); })) void 0; });
let fall = 0, slow = 0; const kinds = {}; for (let s = 1; s <= 300; s++) { const t = performance.now(), d = growRoom(s, 1 + (s % 5), 1560); slow = Math.max(slow, performance.now() - t); if (d === HALLS[0].rooms[2]) fall++; else { const k = [...new Set(d.gems.map((g) => g.k))].join('+'); kinds[k] = (kinds[k] ?? 0) + 1; } }
console.log('rooms bad', bad, '| grown: fallback', fall, 'slowest ms', Math.round(slow), JSON.stringify(kinds)); await v.close(); if (bad || fall) process.exitCode = 1;
