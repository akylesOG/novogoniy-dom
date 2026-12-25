import { describe, expect, it } from 'vitest';
import { Climber, type Env } from '../../src/chores/leopard/climb';
import { freeWall, qualityOf, readDiary, starsOf, WALLS, type WallDef } from '../../src/chores/leopard/data';
import { buildWall, inIce, pointOn, type Hold } from '../../src/chores/leopard/wall';

const env: Env = { wind: 0, shelter: false, cold: 1, warm: 1, crampons: false };
/** A patient player: always the lower hand, to the best hold a comfortable reach above the other one, along the chosen side. */
function play(def: WallDef, side: 0 | 1, salt = 0, e = env): { ok: boolean; y: number; falls: number; moves: number; t: number } {
  const w = buildWall(def, 1560, salt), c = new Climber(w, 360); let last = -1, falls = 0, moves = 0, t = 0; const dt = 1 / 60;
  if (def.moment === 'storm') w.holds.push({ id: 7777, kind: 'chain', x: 360, y: 0, q: 0.9, sec: 3, line: 0, seg: [360, w.shelves[2].y - 40, 360, w.shelves[3].y + 20] });
  const run = (s: number) => { for (let i = 0; i < s * 60; i++) { c.step(dt, e); t += dt; for (const v of c.ev.splice(0)) if (v.t === 'slip') falls++; } };
  run(0.3); const p = { x: 0, y: 0 }, bad = new Map<string, number>();
  for (let m = 0; m < 170; m++) {
    const [a, b] = c.hands; if (a.hold === w.top.hold && b.hold === w.top.hold) return { ok: true, y: c.y, falls, moves, t };
    const i = c.held === 2 ? (Math.abs(a.y - b.y) < 30 && last >= 0 ? 1 - last : a.y > b.y ? 0 : 1) : c.pick(0, 0), o = c.hands[1 - i], ox = o.hold ? o.x : c.x, oy = o.hold ? o.y : c.y + 10; let best: { x: number; y: number; k: Hold | null } | null = null, bs = -1e9;
    const sec = w.sections.find((s) => oy <= s.yb + 60 && oy > s.yt + 12) ?? w.sections[w.sections.length - 1], cx = sec.cx[side];
    const add = (x: number, y: number, k: Hold | null) => { const d = Math.hypot(o.hold ? x - ox : 0, y - oy); if (d > (o.hold ? 176 : 170) || (o.hold && oy - y > 132)) return; const s = (oy - y) - Math.abs(x - cx) * 0.55 - (d > 140 ? 25 : 0) - (bad.get(`${Math.round(x)},${Math.round(y)}`) ?? 0) * 90; if (s > bs) { bs = s; best = { x, y, k }; } };
    for (const k of w.holds) { if (k.gone || k.kind === 'find' || k.kind === 'piton' || k.kind === 'axe') continue; if (k.seg) { for (const q of [40, 75, 105, 125]) { pointOn(k, k.kind === 'shelf' ? (k === o.hold ? Math.abs(cx - ox) > 60 ? ox + Math.sign(cx - ox) * Math.min(120, Math.abs(cx - ox)) : ox + (i ? 1 : -1) * 64 : cx) : ox, oy - q, p); if (k === o.hold && Math.hypot(p.x - o.x, p.y - o.y) < 40) continue; add(p.x, p.y, k); if (k.kind === 'shelf' && k !== o.hold) { pointOn(k, ox, oy - q, p); add(p.x, p.y, k); } } } else if (k !== o.hold) add(k.x, k.y, k); }
    if (o.hold?.kind === 'shelf') for (const q of [-70, 70]) { pointOn(o.hold, ox + q, oy, p); if (Math.abs(p.x - ox) > 36) add(p.x, p.y, o.hold); }
    for (const f of w.ice) for (const g of f.glints) if (Math.hypot(g.x - ox, g.y - oy) > 30) add(g.x, g.y, null);
    if (c.mode === 'rope') { const s = w.shelves.find((q) => Math.abs(q.y - c.anchor!.y) < 80)!; best = { x: Math.max(s.x0 + 30, Math.min(s.x1 - 30, c.x)), y: s.y, k: s.hold }; }
    if (!best) return { ok: false, y: c.y, falls, moves, t }; const B: { x: number; y: number; k: Hold | null } = best; moves++; c.start(i); const h = c.hands[i], x0 = h.x, y0 = h.y;
    for (let k = 0; k < 22; k++) { const q = Math.min(1, k / 14); c.want = { x: x0 + (B.x - x0) * q, y: y0 + (B.y - y0) * q }; run(dt); } if (!inIce(w, h.x, h.y) && !h.near) run(0.35); c.drop(); run(c.grip < 0.5 ? 1.5 : 0.35);
    const q = `${Math.round(B.x)},${Math.round(B.y)}`; bad.set(q, (bad.get(q) ?? 0) + (Math.hypot(h.x - B.x, h.y - B.y) > 40 ? 1 : 0.4)); last = i;
  }
  return { ok: false, y: c.y, falls, moves, t };
}
describe('snow leopard: the wall', () => {
  it('every wall of the story can be climbed by its left and its right side', () => {
    for (const d of WALLS) for (let salt = 0; salt < 5; salt++) for (const s of [0, 1] as const) { const r = play(d, s, salt); expect(r.ok, `${d.id} side ${s} variant ${salt} ${JSON.stringify(r)}`).toBe(true); }
  });
  it('so can the walls of any day', () => { for (let i = 0; i < 24; i++) for (const s of [0, 1] as const) { const r = play(freeWall(900 + i, i % 3), s); expect(r.ok, `day ${i} side ${s} ${JSON.stringify(r)}`).toBe(true); } });
  it('a fall ends in a swing within reach of the shelf, never on the ground', () => {
    const w = buildWall(WALLS[0]), c = new Climber(w, 360), s = w.shelves[0]; c.stand(330, s.y + 150); for (const [i, h] of c.hands.entries()) { h.hold = s.hold; h.x = 300 + i * 60; h.y = s.y; } c.ground = false; for (let i = 0; i < 60; i++) c.step(1 / 60, env); expect(c.anchor).toBeTruthy(); c.slip(); for (let i = 0; i < 600; i++) c.step(1 / 60, env);
    expect(c.mode).toBe('rope'); expect(Math.abs(c.y - s.y)).toBeLessThan(200); const i = c.pick(c.x, s.y); c.start(i); c.want = { x: c.x, y: s.y }; for (let k = 0; k < 60; k++) c.step(1 / 60, env); expect(c.mode).toBe('wall');
  });
  it('a find in its niche is picked up by touch and the hand stays free', () => {
    const w = buildWall(WALLS[0]), c = new Climber(w, 360), f = w.finds[0], k = w.holds.filter((q) => q.sec === f.sec && !q.seg && q.kind === 'knob').sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0]; c.ground = false; for (const h of c.hands) { h.hold = k; h.x = k.x; h.y = k.y; } c.x = k.x; c.y = k.y + 120; const i = f.x < k.x ? 0 : 1; c.start(i); c.want = { x: f.x, y: f.y }; for (let q = 0; q < 60; q++) c.step(1 / 60, env); expect(f.gone).toBe(true); expect(c.drag).toBe(i);
  });
  it('old, broken and missing saves load', () => {
    expect(readDiary(undefined).mountain).toEqual({ trust: 0 }); const d = readDiary({ done: 'x', marks: { print: 99, zz: 1 }, finds: { feather: 2, dragon: 1 }, kind: 5, scarf: 0xff }); expect(d).toMatchObject({ done: 0, marks: { print: 7 }, finds: { feather: 2 }, kind: 0.12, scarf: 0xff }); expect(readDiary({ done: 7 }).mountain.trust).toBe(1);
    expect(starsOf(qualityOf({ falls: 1, scares: 0, finds: [], followed: 0, holds: 30, kind: 0 }))).toBe(3); expect(starsOf(qualityOf({ falls: 9, scares: 5, finds: [], followed: 0, holds: 30, kind: 0 }))).toBe(1);
  });
});
