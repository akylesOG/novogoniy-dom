import { describe, expect, it } from 'vitest';
import { Glass, MOULDS, type MouldId } from '../../src/chores/glass/sim';

const D = 1 / 60, still = { flame: null, breath: 0, pull: 0, pinch: null, mould: null };
describe('glass: there is always enough of it', () => {
  for (const id of Object.keys(MOULDS) as MouldId[]) for (const cold of [0, 20]) it(`fills the ${id} mould, ${cold ? 'cold' : 'hot'}`, () => {
    const g = new Glass(); for (let t = 0; t < cold; t += D) g.step(D, still);
    let done = 0; for (let t = 0; t < 8 && !done; t += D) { const o = g.step(D, { ...still, breath: 1, mould: MOULDS[id] }); expect(o.popped).toBeNull(); if (o.full > 0.86) done = t; }
    expect(done).toBeGreaterThan(0);
  });
  it('a plain ball blows bigger than 160 before it can pop, and one more coat makes it bigger at once', () => {
    const g = new Glass(); for (let t = 0; t < 20 && g.maxR < 160; t += D) { g.omega = 4; expect(g.step(D, { ...still, breath: 1, flame: { s: g.L / 2, power: 0.8 } }).popped).toBeNull(); }
    expect(g.maxR).toBeGreaterThanOrEqual(160);
    const a = new Glass(), r = a.maxR; a.gather(); expect(a.maxR).toBeGreaterThan(r * 1.1);
  });
  it('a pressed snowman keeps its waist over the burner', () => {
    const g = new Glass(); for (let t = 0; t < 8; t += D) if (g.step(D, { ...still, breath: 1, mould: MOULDS.snow }).full > 0.86) break;
    g.chill(); for (let t = 0; t < 4; t += D) g.step(D, { ...still, flame: { s: 80, power: 0.35 } });
    const at = (k: number) => g.radiusAt(g.L * k); expect(at(0.4)).toBeLessThan(at(0.22) * 0.9); expect(at(0.4)).toBeLessThan(at(0.68) * 0.6);
  });
  it('a careful blower can still make the tiny ball for the house spirit', () => { expect(new Glass().maxR).toBeLessThan(58); });
});
