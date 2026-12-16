import { describe, expect, it } from 'vitest';
import { recipes, REQUIRED_SFX } from '../../src/audio/sfx';

describe('sfx bank', () => {
  it('has every required sound', () => {
    for (const n of REQUIRED_SFX) expect(Object.keys(recipes)).toContain(n);
  });
  it('has the character sounds the chores play', () => {
    for (const n of ['fizz', 'giggle', 'caw', 'sand', 'plug', 'hiss', 'jingle', 'roll', 'cheer']) {
      expect(typeof recipes[n], n).toBe('function');
    }
  });
});
