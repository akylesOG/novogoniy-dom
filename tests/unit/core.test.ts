import { describe, expect, it } from 'vitest';
import { dayKey, isMidnightWindow, makeClock, phaseAt } from '../../src/core/clock';
import { parseDebug } from '../../src/core/debug';
import { SaveStore, migrate, defaultSave, type KV } from '../../src/core/save';
import { defaultStars } from '../../src/core/stars';

const memKV = (): KV => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

describe('debug params', () => {
  it('parses all params', () => {
    const d = parseDebug('?scene=hub&time=21:30&date=2026-12-31&lang=en&reset=1&stars=50&debug=1');
    expect(d).toMatchObject({ scene: 'hub', time: { h: 21, m: 30 }, date: { y: 2026, mo: 12, d: 31 }, lang: 'en', reset: true, stars: 50, debug: true });
  });
  it('ignores junk', () => {
    const d = parseDebug('?time=abc&lang=de&stars=-1');
    expect(d.time).toBeUndefined();
    expect(d.lang).toBeUndefined();
    expect(d.stars).toBeUndefined();
  });
});

describe('clock', () => {
  it('fakes time and keeps ticking', () => {
    let real = new Date(2026, 5, 1, 10, 0, 0).getTime();
    const clock = makeClock({ time: { h: 23, m: 58 }, date: { y: 2026, mo: 12, d: 31 } }, () => real);
    expect(dayKey(clock())).toBe('2026-12-31');
    expect(isMidnightWindow(clock())).toBe(true);
    real += 3 * 60 * 1000;
    expect(dayKey(clock())).toBe('2027-01-01');
    expect(isMidnightWindow(clock())).toBe(true);
  });
  it('maps winter phases', () => {
    expect(phaseAt(3)).toBe('night');
    expect(phaseAt(7)).toBe('dawn');
    expect(phaseAt(12)).toBe('day');
    expect(phaseAt(16.5)).toBe('dusk');
    expect(phaseAt(20)).toBe('night');
  });
});

describe('save', () => {
  it('migrates partial / junk data', () => {
    expect(migrate(null)).toEqual(defaultSave());
    const m = migrate({ stars: 5, tree: { lightsOn: true } });
    expect(m.stars).toBe(5);
    expect(m.tree.lightsOn).toBe(true);
    expect(m.tree.ornaments).toEqual([]);
    expect(m.settings.music).toBe(true);
  });
  it('daily completion resets on a new day, best stars kept', () => {
    const s = new SaveStore(memKV());
    s.completeChore('olivier', 2, { bowl: 1 }, '2026-12-20');
    expect(s.isDoneToday('olivier', '2026-12-20')).toBe(true);
    expect(s.isDoneToday('olivier', '2026-12-21')).toBe(false);
    s.completeChore('olivier', 1, undefined, '2026-12-21');
    expect(s.chore('olivier')).toMatchObject({ bestStars: 2, timesDone: 2, state: { bowl: 1 } });
    expect(s.get().stars).toBe(3);
  });
  it('persists and buys', () => {
    const kv = memKV();
    const a = new SaveStore(kv);
    a.update((d) => { d.stars = 10; });
    expect(a.buy('orn.cosmonaut', 6)).toBe(true);
    expect(a.buy('orn.cosmonaut', 6)).toBe(false);
    expect(a.buy('orn.corn', 6)).toBe(false);
    const b = new SaveStore(kv);
    expect(b.get().stars).toBe(4);
    expect(b.owns('orn.cosmonaut')).toBe(true);
  });
  it('export / import round-trips (with Cyrillic)', () => {
    const a = new SaveStore(memKV());
    a.update((d) => { d.stars = 7; d.chores['finale'] = { bestStars: 3, timesDone: 1, state: { wish: 'Ёлка 🎄' } }; });
    const code = a.exportCode();
    const b = new SaveStore(memKV());
    expect(b.importCode(code)).toBe(true);
    expect(b.get().stars).toBe(7);
    expect((b.chore('finale').state as { wish: string }).wish).toBe('Ёлка 🎄');
    expect(b.importCode('not a code')).toBe(false);
  });
});

describe('stars', () => {
  it('never gives 0 and rewards quality + speed', () => {
    expect(defaultStars({ quality: 0, seconds: 999 }, 30)).toBe(1);
    expect(defaultStars({ quality: 0.9, seconds: 999 }, 30)).toBe(2);
    expect(defaultStars({ quality: 0.1, seconds: 10 }, 30)).toBe(2);
    expect(defaultStars({ quality: 0.9, seconds: 10 }, 30)).toBe(3);
  });
});
