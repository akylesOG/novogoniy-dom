/**
 * SPARKLERS geometry — pure functions, no Phaser.
 * Trace shapes (star, heart, snowflake, the coming year, circle) as polyline strokes, sampled into evenly spaced
 * target dots. Tracing = lighting dots by passing the sparkler tip within LIT_R of them.
 */
export interface Pt { x: number; y: number }
export type ShapeId = 'star' | 'heart' | 'snowflake' | 'year' | 'circle';
export const SHAPE_IDS: ShapeId[] = ['star', 'heart', 'snowflake', 'year', 'circle'];

/** Distance (game units) within which the sparkler tip lights a target dot. */
export const LIT_R = 34;
/** Share of a shape's dots that must be lit to count it as traced. */
export const DONE_AT = 0.86;
/** Spacing of target dots along the strokes. */
export const DOT_STEP = 15;

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Seeded order of today's shapes. The year is always among the first three (it is the special one). */
export function shapeOrder(seed: number): ShapeId[] {
  const r = rng(seed);
  const ids = [...SHAPE_IDS];
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const yi = ids.indexOf('year');
  if (yi > 2) { ids.splice(yi, 1); ids.splice(1 + Math.floor(r() * 2), 0, 'year'); }
  return ids;
}

/** The year being celebrated: in Dec (or any month ≥ July) it is next year, in January… it is this one. */
export function comingYear(d: Date): number {
  return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear();
}

// ── digit glyphs in a 0..1 × 0..1 box (y down) ──
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 10): Pt[] => {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry }); }
  return out;
};
const P = (...xy: number[]): Pt[] => { const o: Pt[] = []; for (let i = 0; i < xy.length; i += 2) o.push({ x: xy[i], y: xy[i + 1] }); return o; };
const D2R = Math.PI / 180;

export const DIGITS: Record<string, Pt[][]> = {
  '0': [arc(0.5, 0.5, 0.42, 0.5, -90 * D2R, 270 * D2R, 20)],
  '1': [P(0.22, 0.24, 0.6, 0, 0.6, 1)],
  '2': [[...arc(0.5, 0.29, 0.38, 0.29, 195 * D2R, 380 * D2R, 9), ...P(0.12, 1, 0.92, 1)]],
  '3': [[...arc(0.48, 0.25, 0.36, 0.25, 200 * D2R, 450 * D2R, 9), ...arc(0.48, 0.72, 0.4, 0.28, -90 * D2R, 160 * D2R, 10)]],
  '4': [P(0.7, 1, 0.7, 0, 0.08, 0.68, 0.95, 0.68)],
  '5': [[...P(0.85, 0, 0.2, 0, 0.14, 0.44), ...arc(0.48, 0.69, 0.4, 0.31, -125 * D2R, 155 * D2R, 11)]],
  '6': [[...arc(0.55, 0.45, 0.4, 0.45, -60 * D2R, -180 * D2R, 6), ...arc(0.5, 0.7, 0.42, 0.3, 180 * D2R, 540 * D2R, 16)]],
  '7': [P(0.08, 0, 0.92, 0, 0.38, 1)],
  '8': [[...arc(0.5, 0.25, 0.32, 0.25, 90 * D2R, 450 * D2R, 14), ...arc(0.5, 0.74, 0.4, 0.26, -90 * D2R, 270 * D2R, 16)]],
  '9': [[...arc(0.5, 0.3, 0.42, 0.3, 0, 360 * D2R, 16), ...arc(0.45, 0.55, 0.47, 0.45, 0, 120 * D2R, 6)]],
};

/** Strokes of a shape centered at (cx, cy) fitting a box of half-size s. */
export function shapeStrokes(id: ShapeId, cx: number, cy: number, s: number, year = 2027): Pt[][] {
  const at = (x: number, y: number): Pt => ({ x: cx + x * s, y: cy + y * s });
  switch (id) {
    case 'star': {
      const pts: Pt[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1;
        pts.push(at(Math.cos(a) * r, Math.sin(a) * r + 0.08));
      }
      return [pts];
    }
    case 'heart': {
      const pts: Pt[] = [];
      for (let i = 0; i <= 48; i++) {
        const t = (i / 48) * Math.PI * 2;
        const x = 16 * Math.sin(t) ** 3;
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        pts.push(at(x / 17, y / 17 + 0.1));
      }
      return [pts];
    }
    case 'circle': {
      const pts: Pt[] = [];
      for (let i = 0; i <= 48; i++) { const a = -Math.PI / 2 + (i / 48) * Math.PI * 2; pts.push(at(Math.cos(a) * 0.9, Math.sin(a) * 0.9)); }
      return [pts];
    }
    case 'snowflake': {
      const out: Pt[][] = [];
      for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 3;
        out.push([at(Math.cos(a), Math.sin(a)), at(-Math.cos(a), -Math.sin(a))]);
      }
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 3;
        const bx = Math.cos(a) * 0.58, by = Math.sin(a) * 0.58;
        const l = 0.34;
        out.push([
          at(bx + Math.cos(a - 1.0) * l, by + Math.sin(a - 1.0) * l),
          at(bx, by),
          at(bx + Math.cos(a + 1.0) * l, by + Math.sin(a + 1.0) * l),
        ]);
      }
      return out;
    }
    case 'year': {
      const digits = String(year).split('');
      const h = 0.78, w = h * 0.6, gap = h * 0.2;
      const total = digits.length * w + (digits.length - 1) * gap;
      const out: Pt[][] = [];
      digits.forEach((d, i) => {
        const x0 = -total / 2 + i * (w + gap);
        for (const st of DIGITS[d] ?? []) out.push(st.map((p) => at(x0 + p.x * w, -h / 2 + p.y * h)));
      });
      return out;
    }
  }
}

/** Resample strokes into evenly spaced dots (each stroke keeps its own ends). */
export function sampleStrokes(strokes: Pt[][], step = DOT_STEP): Pt[] {
  const out: Pt[] = [];
  for (const st of strokes) {
    let carry = 0;
    out.push({ ...st[0] });
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let d = step - carry;
      while (d <= len) { out.push({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len }); d += step; }
      carry = len - (d - step);
    }
    const last = st[st.length - 1], prev = out[out.length - 1];
    if (Math.hypot(last.x - prev.x, last.y - prev.y) > step * 0.45) out.push({ ...last });
  }
  // drop near-duplicates (closed loops, shared stroke ends)
  return out.filter((p, i) => out.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < step * 0.4) === i);
}

/** Distance from p to segment ab. */
export function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Mark dots lit by the tip moving from a to b. Returns indices newly lit. */
export function lightAlong(dots: Pt[], lit: boolean[], a: Pt, b: Pt, r = LIT_R): number[] {
  const fresh: number[] = [];
  for (let i = 0; i < dots.length; i++) {
    if (lit[i]) continue;
    if (distToSeg(dots[i], a, b) <= r) { lit[i] = true; fresh.push(i); }
  }
  return fresh;
}

export const coverage = (lit: boolean[]) => (lit.length ? lit.filter(Boolean).length / lit.length : 0);

/** Quality 0..1 = traced shapes / 3. */
export const qualityOf = (shapesDone: number) => Math.max(0, Math.min(1, shapesDone / 3));
/** Stars: 3 shapes ★★★, 2 → ★★, else ★ (never 0). */
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.99 ? 3 : q >= 0.66 ? 2 : 1);
