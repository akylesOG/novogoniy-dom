import { describe, expect, it } from 'vitest';
import { DEMO, parseLiving } from '../../src/mountain/living';

describe('living mountain', () => {
  const empty = { aurora: { ribbons: [] }, icecave: { light: 0, creatures: [] }, balloon: { look: null, huts: 0 }, hut: { guests: 0, book: [] }, leopard: { trust: 0, scarf: null }, cablecar: { cabins: [], lights: 0 } };
  it('shows nothing for missing or broken data', () => {
    expect(parseLiving({})).toEqual(empty);
    expect(parseLiving({ aurora: { ribbons: [null, { p: [1, 2], m: 'rose' }, { p: [0, 0, 1, 'a'], m: 'rose' }, { p: [0, 0, 1, 1], m: 'toString' }] }, icecave: { light: NaN, creatures: ['dragon', 4] }, balloon: { look: { c: 'red' }, huts: 'many' }, hut: { guests: null, book: [{ ru: 5 }, 'x'] }, leopard: 3, cablecar: { cabins: [{ dress: 1 }] } })).toEqual(empty);
  });
  it('keeps the sample data as it is, also through JSON', () => { expect(JSON.parse(JSON.stringify(parseLiving(JSON.parse(JSON.stringify(DEMO)))))).toEqual(JSON.parse(JSON.stringify({ ...DEMO, cablecar: { ...DEMO.cablecar, cabins: DEMO.cablecar.cabins.map((c) => ({ ...c, gifts: c.gifts === true })) } }))); });
  it('keeps the good half of partial data, the newest, within limits', () => {
    const l = parseLiving({ aurora: { ribbons: Array.from({ length: 9 }, (_, i) => ({ p: [0, 0, 2, i / 10], m: 'ice' })) }, hut: { guests: 99, book: [{ en: 'only English' }] }, balloon: { look: { c: 5, p: 'plaid' }, huts: 3.7 }, leopard: { trust: 4 } });
    expect(l.aurora.ribbons).toHaveLength(5); expect(l.aurora.ribbons[4]).toEqual({ p: [0, 0, 1, 0.8], m: 'ice', h: 1 }); expect(l.hut).toEqual({ guests: 6, book: [{ ru: 'only English', en: 'only English' }] }); expect(l.balloon).toEqual({ look: { c: 5, d: undefined, p: undefined }, huts: 3 }); expect(l.leopard.trust).toBe(1);
  });
});
