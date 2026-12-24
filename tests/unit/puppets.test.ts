import { expect, it } from 'vitest';
import S from '../../src/chores/puppets/i18n';
import { ALL_ENDS, GALA_ENDS, GROUP, GUESTS, HELLO, IMPROV, INTER, PLAYS, PROLOGUE, answer, type Beat } from '../../src/chores/puppets/plays';
import { GESTS, Hand, type Gest } from '../../src/chores/puppets/gest';
import { House, starsOf } from '../../src/chores/puppets/mood';
import { ACTS, BUILD, Body, REST, type Who } from '../../src/chores/puppets/sim';
import { finish, readSave } from '../../src/chores/puppets/data';
import { parseLiving } from '../../src/fair/living';

// Petrushka: the hand, the house, the web of plays, the saves.
const tr = (l: string, k: string): string | undefined => (S as unknown as Record<string, Record<string, string>>)[l]?.[k];
const OPS = 'in lurk out say act all w wear hat give take prop rm swap eat set cry crowd fx grow nose fly land glow mitt dog'.split(' ');
const steps = (t: string): string[] => t.split(';').map((x) => x.trim()).filter((x) => x && !x.startsWith('>'));
const lint = (t: string): void => { for (const s of steps(t)) { const [op, arg = ''] = s.split(':'), [a, b] = arg.split(','); expect(OPS, s).toContain(op); if (op === 'say') for (const l of ['ru', 'en']) expect(tr(l, 's.' + b), `${l} ${s}`).toBeTruthy(); if (op === 'cry') for (const l of ['ru', 'en']) expect(tr(l, 'k.' + a), `${l} ${s}`).toBeTruthy(); if (op === 'act') expect(ACTS[b], s).toBeTruthy(); if (op === 'all') expect(ACTS[a], s).toBeTruthy(); if (['in', 'say', 'act', 'out'].includes(op)) expect(BUILD[a as Who], s).toBeTruthy(); } };

it('every play: all answers lead somewhere, all scenes and endings can be reached', () => {
  for (const p of PLAYS) { const seen = new Set<string>(), ends = new Set<string>(), todo = ['start']; while (todo.length) { const k = todo.pop()!; if (seen.has(k)) continue; seen.add(k); const b = p.beats[k]; expect(b, `${p.id}.${k}`).toBeTruthy(); lint(b.do); for (const g of GESTS) { const a = answer(b, g); expect(a, `${p.id}.${k}.${g}`).not.toBe('>*'); lint(a); const to = a.split(';').pop()!.trim(); expect(to[0]).toBe('>'); if (to === '>!near') ['dM', 'dG', 'dX'].forEach((e) => ends.add(e)); else if (to[1] === '!') ends.add(to.slice(2)); else todo.push(to.slice(1)); } }
    expect([...seen].sort()).toEqual(Object.keys(p.beats).sort()); expect([...ends].sort()).toEqual(Object.keys(p.ends).sort()); }
  for (const b of [PROLOGUE, ...Object.values(INTER)] as Beat[]) { lint(b.do); for (const g of GESTS) { const a = answer(b, g); lint(a); expect(a.endsWith('>*')).toBe(true); } }
  for (const w of GUESTS) { lint(HELLO[w]); for (const g of GESTS) lint(IMPROV[w][g]); } expect(Object.keys(GROUP).length).toBe(8);
  for (const [p, e] of ALL_ENDS) for (const l of ['ru', 'en']) { expect(tr(l, `e.${p}.${e}`), `${p}.${e}`).toBeTruthy(); expect(tr(l, `h.${p}.${e}`), `${p}.${e}`).toBeTruthy(); } expect(Object.keys(GALA_ENDS).length).toBe(4);
});
/** a finger path at 60 fps → what it was read as */
const read = (f: (t: number) => [number, number], sec: number, under: (y: number) => boolean = () => false): Gest[] => { const h = new Hand(), out: Gest[] = []; h.down(360, 900, 0); for (let i = 1; i < sec * 60; i++) { const t = i / 60, [x, y] = f(t); const g = h.move(360 + x, 900 + y, t, under(y)); if (g) out.push(g); } const u = h.up(sec); if (u) out.push(u); return out; };
it('the hand is read generously', () => {
  for (const amp of [18, 30, 55]) for (const sp of [9, 13, 18]) { expect(read((t) => [Math.sin(t * sp) * 3, Math.sin(t * sp) * amp], 1.6)[0], `nod ${amp} ${sp}`).toBe('nod'); }
  for (const amp of [20, 40, 70]) for (const sp of [18, 26, 34]) expect(read((t) => [Math.sin(t * sp) * amp, Math.sin(t * sp * 0.5) * 5], 1.2)[0], `shake ${amp} ${sp}`).toBe('shake');
  expect(read((t) => [0, Math.min(230, t * 1500)], 0.6)[0]).toBe('faint'); expect(read((t) => [0, -Math.min(200, t * 1500)], 0.5)[0]).toBe('jump'); expect(read((t) => [Math.sin(t * 6) * 110, Math.cos(t * 6) * 80 - 80], 1.6)).toContain('dance');
  expect(read(() => [0, 0], 2)).toEqual(['still']); expect(read((t) => [0, Math.min(290, t * 230)], 1.8, (y) => y > 200)).toContain('hide'); expect(read(() => [0, 0], 0.12)).toEqual(['whack']); expect(read((t) => [t * 100, 0], 0.8)).toEqual([]);
});
it('variety and timing beat repetition; silence and stale jokes bring the bubliki', () => {
  const show = (gs: Gest[], after = 0.9): House => { const h = new House('faint'); for (const g of gs) { h.gag({ g, after }); h.tick(3, true); } return h; };
  const good = show(['nod', 'whack', 'faint', 'dance', 'hide', 'faint', 'shake']), same = show(Array(7).fill('whack')); expect(starsOf(good.quality)).toBe(3); expect(starsOf(same.quality)).toBe(1); expect(same.rains).toBeGreaterThan(0); expect(good.rains).toBe(0); expect(good.grumpLaughed).toBe(true); expect(starsOf(show(['nod', 'shake', 'nod', 'whack', 'nod', 'whack']).quality)).toBeGreaterThan(1);
});
it('a puppet flops but never flies apart', () => {
  for (const w of Object.keys(BUILD) as Who[]) for (const dt of [1 / 120, 1 / 60, 1 / 25]) { const b = new Body(BUILD[w], 1, 360, 840); for (let i = 0; i < 400; i++) { const t = i * dt; if (i % 50 === 0) b.hit(620, -160); if (i % 70 === 0) b.whack(); b.step(dt, 360 + Math.sin(t * 25) * 250, 820 + Math.cos(t * 19) * 200, 24, REST, 850); for (const v of [b.hx, b.hy, b.nx, b.ny, b.ha]) expect(Number.isFinite(v)).toBe(true); expect(Math.hypot(b.nx - 360, b.ny - 700)).toBeLessThan(900); } }
});
it('saves', () => {
  for (const x of [null, 7, 'x', [], {}, { shows: -3, ends: 'no', stars: [9], who: 'Z', fair: 1 }, { ends: ['fir.two', 'fir.two', 'a.b', 4], who: 'M', stars: { fir: 7, ded: 2.5 } }]) { const s = readSave(x); expect(s.who).toBe('P'); expect(s.shows).toBeGreaterThanOrEqual(0); expect(readSave(JSON.parse(JSON.stringify(s)))).toEqual(s); }
  const s = readSave(null), n = finish(s, 'fir', 'two', 2); expect(n.fresh).toBe(true); expect(n.plays).toEqual(['ded']); expect(finish(s, 'fir', 'two', 1).fresh).toBe(false); expect(s.stars.fir).toBe(2); const f = parseLiving({ puppets: s.fair } as never).puppets; expect(f.posters.length).toBe(1); expect(f.crowd).toBeGreaterThan(0);
});
