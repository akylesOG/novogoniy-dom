import { expect, it } from 'vitest';
import { DRUMS, LOST, fragment, toFair, newTune, ownDrum } from '../../src/chores/organ/music';
import { readSave, pack } from '../../src/chores/organ/state';
import { Machine } from '../../src/chores/organ/machine';
import { Crank } from '../../src/chores/organ/crank';
import { parseLiving } from '../../src/fair/living';
import { SCALES } from '../../src/chores/organ/music';

// The barrel organ: its tunes, its saves, the pin drum and the hand on the crank.
it('drums', () => { for (const d of Object.values(DRUMS)) { expect(d.n % d.bar).toBe(0); expect(d.comb.length).toBe(11); for (const p of d.pins) { expect(p.k).toBeGreaterThanOrEqual(0); expect(p.k).toBeLessThan(16); expect(p.s).toBeLessThan(d.n); } const t = toFair(d)!; expect(parseLiving({ organ: { tune: t } }).organ.tune!.n.length).toBe(t.n.length); }
  for (const l of LOST) expect(fragment(l.id, l.from, l.n).length).toBeGreaterThan(2);});
it('save', () => { for (const x of [null, 5, {}, { own: [1, { pins: 'x' }], drums: 3, fair: 7, friends: [] }, { own: [{ scale: 9, bar: 8, pins: [[1, 5, 1], [99, 1, 1], ['a']] }] }]) { const s = readSave(x); expect(s.own.length).toBe(3); expect(readSave(JSON.parse(JSON.stringify(pack(s))))).toEqual(s); } expect(SCALES.length).toBe(3); expect(ownDrum(0, newTune()).n).toBe(24); });
it('machine', () => { const m = new Machine(); m.load(DRUMS.augustin); let up = 0, dn = 0; m.onLift = () => up++; m.onUp = () => dn++; for (let i = 0; i < 960; i++) m.advance(0.1, 0.016); expect(up).toBe(DRUMS.augustin.pins.length); up = 0; for (let i = 0; i < 960; i++) m.advance(-0.1, 0.016); expect(Math.abs(up - DRUMS.augustin.pins.length)).toBeLessThan(3); });
it('crank', () => { for (const [cx, cy, r, w] of [[0, 0, 100, 0.6], [90, -60, 45, 0.7], [-60, 80, 30, 0.8], [0, 0, 100, -0.5]]) { const c = new Crank(0, 0); let a = 0; c.grab(cx + r, cy); const v: number[] = []; for (let i = 0; i < 360; i++) { a += (w * 2 * Math.PI) / 60; c.move(cx + r * Math.cos(a), cy + r * Math.sin(a)); c.update(1 / 60); if (i > 180) v.push(c.w); } const m = v.reduce((x, y) => x + y) / v.length; expect(Math.abs(m - w)).toBeLessThan(0.08); c.release(); let t = 0; while (c.w && t < 60) { c.update(1 / 60); t += 1 / 60; } } });
