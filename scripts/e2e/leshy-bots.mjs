// Thousands of hunts without a screen: is the Leshy a riddle and not a lottery?   node scripts/e2e/leshy-bots.mjs [--n 4000]
//   sight  – accuses on first sight            → must be chance (1/n)
//   first  – accuses the first odd thing seen  → must be poor
//   novice – random tricks on whatever is untested, accuses at two different oddities, guesses among the odd when the pocket is empty
//   clever – uses every clue the way the game teaches → must nearly always be right the first time
import { Case, board, deal, pools, PROBES } from '../../src/chores/leshy/hunt.ts';
const N = Number(process.argv[process.argv.indexOf('--n') + 1]) || 3000, RS = 150, R0 = 146, colX = (c) => 360 + (c - 2) * 129;
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a, r) => a[Math.floor(r() * a.length)];
function setup(seed, level) {
  const r = rng(seed * 7919 + level * 31 + 11), hunt = seed % 2, d = deal(r, level, hunt, { au: r(), snow: r(), coat: r(), ginger: r() }, false), b = board(r, d.cfg.n, colX, 400, RS, R0), c = new Case(r, b.spots, d.cfg);
  return { r, c, b, tools: { ...d.tools }, groups: pools(b.spots, R0), tests: 0, more: 0 };
}
export function clever(g) {
  const { c, tools, groups } = g;
  for (let k = 0; k < 40; k++) {
    const S = c.suspects(); if (S.length === 1) return S[0];
    if (tools.yarn && S.length > 3) { const xs = S.map((i) => g.b.spots[i].x).sort((a, b) => a - b), m = Math.floor(xs.length / 2); tools.yarn--; c.yarn((xs[m - 1] + xs[m]) / 2); g.tests++; continue; }
    if (tools.count && S.length > 3) { tools.count--; c.swap(); g.tests++; continue; }
    let best, bs = 0;
    for (const t of PROBES) if (tools[t]) for (const q of groups) { let s = 0; for (const i of q) if (S.includes(i) && c.seen[i][t] === undefined) s += t === c.learnt ? 0.25 : c.odd(i) ? 1.15 : 1; s -= Math.max(0, 1 - (tools[t] - 1)) * 0.05; if (s > bs) { bs = s; best = [t, q]; } }
    if (!best) { const t = PROBES.filter((q) => q in tools && q !== c.learnt); tools[pick(t, g.r)]++; g.more++; continue; } // he lends another go (the game does the same)
    tools[best[0]]--; c.probe(best[0], best[1]); g.tests++;
  }
  return -1;
}
const honest = (c, i) => Object.values(c.seen[i]).filter((v) => v === false).length > (c.poker ? 1 : 0);
const novice = (g) => { const { c, tools, groups, r } = g; for (;;) { const two = [...Array(c.n).keys()].find((i) => c.odd(i) > 1); if (two !== undefined) return two; const ts = PROBES.filter((t) => tools[t]), open = groups.filter((q) => q.some((i) => !honest(c, i))); if (!ts.length || !open.length) { const o = [...Array(c.n).keys()].filter((i) => !honest(c, i)); return pick(o.length ? o : [0], r); } const t = pick(ts, r), size = Math.max(...open.map((q) => q.length)); tools[t]--; g.tests++; c.probe(t, pick(open.filter((q) => q.length >= size - 1), r)); } };
const first = (g) => { const { c, tools, groups, r } = g; for (let k = 0; k < 9; k++) { const t = pick(PROBES.filter((q) => tools[q]), r); if (!t) break; tools[t]--; const q = pick(groups, r), a = c.probe(t, q), i = a.indexOf(true); if (i >= 0) return q[i]; } return Math.floor(r() * c.n); };
const sight = (g) => Math.floor(rng(g.b.cells[0] * 13 + g.b.cells[1])() * g.c.n);
const rows = {}; const all = { sight: 0, first: 0, novice: 0, clever: 0 }; let chance = 0, tot = 0;
for (let level = 0; level < 9; level++) {
  const w = { sight: 0, first: 0, novice: 0, clever: 0 }; let tests = 0, more = 0, n = 0, max = 0;
  for (let s = 0; s < N; s++) for (const [k, f] of Object.entries({ sight, first, novice, clever })) { const g = setup(s, level), a = f(g); if (a === g.c.him) { w[k]++; all[k]++; } if (k === 'clever') { tests += g.tests; more += g.more; n += 1 / g.c.n; chance += 1 / g.c.n; tot++; max = Math.max(max, Math.max(...g.groups.map((q) => q.length))); } }
  const p = (x) => (100 * x / N).toFixed(1) + '%'; rows['night ' + level] = { chance: p(n), sight: p(w.sight), 'first odd': p(w.first), novice: p(w.novice), clever: p(w.clever), tricks: (tests / N).toFixed(2), lent: (more / N).toFixed(2), 'most in light': max };
}
console.table(rows); const pc = (x) => (100 * x / tot).toFixed(1); console.log(`all: chance ${pc(chance)}% | first sight ${pc(all.sight)}% | first oddity ${pc(all.first)}% | novice ${pc(all.novice)}% | clever ${pc(all.clever)}%`);
if (all.sight / tot > chance / tot + 0.02 || all.clever / tot < 0.97 || all.first / tot > 0.6) { console.error('✗ the hunt is not fair'); process.exit(1); }
