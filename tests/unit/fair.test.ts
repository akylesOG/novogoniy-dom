import { describe, expect, it } from 'vitest';
import { DEMO, parseLiving } from '../../src/fair/living';

describe('living fair', () => {
  const empty = { glass: { ornaments: [] }, carousel: { figures: [], lights: 0 }, organ: { tune: null }, fireworks: { shells: [] }, puppets: { posters: [], crowd: 0 }, moroz: { windows: 0 } };
  it('shows nothing for missing or broken data', () => {
    expect(parseLiving({})).toEqual(empty);
    expect(parseLiving({ glass: 5, carousel: { figures: 'x', lights: NaN }, organ: { tune: { n: [[60], null, ['a', 1]] } }, fireworks: { shells: [null, { k: 'bomb', c: [1] }, { k: 'ring', c: [] }] }, puppets: { posters: [9, 'a', 1.5], crowd: 'big' }, moroz: null })).toEqual(empty);
  });
  it('keeps the sample data as it is, also through JSON', () => { expect(parseLiving(JSON.parse(JSON.stringify(DEMO)))).toEqual(JSON.parse(JSON.stringify(DEMO))); });
  it('keeps the good half of partial data, the newest, within limits', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ s: 'ball', c: i }));
    const l = parseLiving({ glass: { ornaments: [...many, { s: 'cube', c: 1 }] }, puppets: { posters: [2, 2, 0], crowd: 7 }, moroz: { windows: 999 } });
    expect(l.glass.ornaments).toHaveLength(24); expect(l.glass.ornaments[23].c).toBe(39); expect(l.puppets).toEqual({ posters: [2, 0], crowd: 1 }); expect(l.moroz.windows).toBe(24);
  });
});
