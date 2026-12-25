import { describe, expect, it } from 'vitest';
import { quality, read, starsOf, WISHES, type Pellet } from '../../src/chores/fireworks/data';

const P = (x: number, y: number, c = 1, k = 0): Pellet => ({ x, y, c, k, c2: -1 });
const blob = (cx: number, cy: number, n: number, r: number, c = 1, k = 0): Pellet[] => Array.from({ length: n }, (_, i) => { const a = i * 2.4, d = r * Math.sqrt(i / n); return P(cx + Math.cos(a) * d, cy + Math.sin(a) * d, c, k); });
const ring = (r: number, n: number, c = 1, k = 0): Pellet[] => Array.from({ length: n }, (_, i) => P(Math.cos((i / n) * 6.283) * r, Math.sin((i / n) * 6.283) * r, c, k));
const square = (h: number, per: number): Pellet[] => { const o: Pellet[] = []; for (let i = 0; i < per; i++) { const t = -h + (2 * h * i) / per; o.push(P(t, -h), P(h, t), P(-t, h), P(-h, -t)); } return o; };
const stars = (ps: Pellet[], wish: string, w = 2): number => starsOf(quality(read(ps, w), WISHES.find((x) => x.id === wish)!));

describe('fireworks: stars follow care', () => {
  it('a careful ring for the baker is three stars, a wobbly one too', () => {
    expect(stars(ring(70, 48), 'baker')).toBe(3);
    expect(stars(ring(70, 40).map((p, i) => ({ ...p, x: p.x + (((i * 37) % 11) - 5), y: p.y + (((i * 53) % 13) - 6) })), 'baker')).toBe(3);
  });
  it('a square is a gift, not a bagel', () => {
    for (const q of [square(70, 12), square(40, 7)]) { expect(read(q, 2).f).toBe('gift'); expect(stars(q, 'baker')).toBe(1); }
  });
  it('a hurried handful of the right pellets is not three stars', () => {
    expect(stars(blob(10, 15, 30, 25, 1, 1), 'poet')).toBeLessThan(3);
    expect(stars([...blob(-15, 0, 5, 8, 0), ...blob(15, 0, 5, 8, 3)], 'twins')).toBeLessThan(3);
    expect(stars(ring(60, 8), 'baker')).toBeLessThan(3);
  });
  it('the same wishes done with care are three stars', () => {
    expect(stars([...blob(0, 0, 50, 70, 1, 1), ...ring(85, 40, 4, 1)], 'poet')).toBe(3);
    expect(stars([...blob(-35, 0, 25, 30, 0), ...blob(35, 0, 25, 30, 3)], 'twins')).toBe(3);
    expect(stars(blob(0, 0, 25, 30), 'dunya', 1)).toBe(3);
  });
});
