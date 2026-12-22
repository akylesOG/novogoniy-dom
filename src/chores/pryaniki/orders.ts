import { SHAPES, areaOf, enc, inside, type Cookie, type P, type ShapeId } from './shapes';

/** Family order cards: a wish for one cookie. Fulfilling it is a bonus, ignoring it costs nothing. */
export type Need = 'dots' | 'spr' | 'drg' | 'lines' | 'dip';
export interface Order { id: string; s: ShapeId; c: number; need: Need; n: number; min: number }

/** `id` = i18n key `o_<id>`; `min` = timesDone from which the card may come. */
export const ORDERS: Order[] = [
  { id: 'granny', s: 'star', c: 1, need: 'dots', n: 4, min: 0 },
  { id: 'mom', s: 'fir', c: 2, need: 'drg', n: 3, min: 0 },
  { id: 'dad', s: 'house', c: 0, need: 'spr', n: 2, min: 0 },
  { id: 'sister', s: 'mitten', c: 1, need: 'dip', n: 1, min: 0 },
  { id: 'grandpa', s: 'horse', c: 0, need: 'lines', n: 3, min: 0 },
  { id: 'aunt', s: 'angel', c: 0, need: 'drg', n: 3, min: 0 },
  { id: 'uncle', s: 'bell', c: 2, need: 'dip', n: 1, min: 0 },
  { id: 'neighbour', s: 'snowflake', c: 3, need: 'dots', n: 4, min: 1 },
  { id: 'teacher', s: 'bell', c: 4, need: 'drg', n: 3, min: 2 },
  { id: 'friend', s: 'heart', c: 1, need: 'spr', n: 2, min: 2 },
  { id: 'godmother', s: 'matryoshka', c: 5, need: 'lines', n: 3, min: 3 },
  { id: 'brother', s: 'rocket', c: 3, need: 'dip', n: 1, min: 4 },
];

/** Two cards per run: a newly unlocked one first, then the rest in rotation. */
export function ordersFor(run: number): Order[] {
  const pool = ORDERS.filter((o) => o.min <= run);
  const out = run ? pool.filter((o) => o.min === run).slice(0, 1) : [];
  for (let k = 0; out.length < 2; k++) {
    const o = pool[(run * 2 + k) % pool.length];
    if (!out.some((q) => q.s === o.s)) out.push(o);
  }
  return out;
}

export function fulfils(o: Order, ck: Cookie): boolean {
  if (ck.s !== o.s) return false;
  if (o.need === 'dip') return ck.dp?.[0] === o.c;
  if (!(ck.f === o.c || ck.dp?.[0] === o.c || ck.i.some((s) => s[0] === o.c))) return false;
  if (o.need === 'dots') return ck.i.filter((s) => s.length <= 5).length >= o.n;
  if (o.need === 'lines') return ck.i.filter((s) => s[0] === o.c && s.length > 5).length >= o.n;
  if (o.need === 'spr') return ck.sp.length / 15 >= o.n;
  return ck.d.length / 2 >= o.n;
}

const spots = (id: ShapeId): P[] => ([[0, -0.1], [-0.28, 0.2], [0.28, 0.2], [0, 0.42], [-0.12, -0.4], [0.14, 0.12]] as P[]).filter(([x, y]) => inside(id, x, y));

/** The picture on the card: what the family member imagines. */
export function sample(o: Order): Cookie {
  const ck: Cookie = { s: o.s, b: 90, i: [], sp: [], d: [] };
  if (o.need === 'dip') { ck.dp = [o.c, enc(0.12)]; return ck; }
  if (o.need === 'lines') {
    for (const y of [-0.15, 0.08, 0.3]) ck.i.push([o.c, ...[-0.42, -0.2, 0, 0.2, 0.42].flatMap((x, i) => [enc(x), enc(y + (i % 2 ? 0.05 : -0.05))])]);
    return ck;
  }
  ck.f = o.c;
  const pts = spots(o.s);
  if (o.need === 'dots') for (const [x, y] of pts) ck.i.push([o.c === 0 ? 1 : 0, enc(x), enc(y)]);
  if (o.need === 'drg') for (const [x, y] of pts) ck.d.push(enc(x), enc(y));
  if (o.need === 'spr') pts.forEach(([x, y], k) => { for (let i = 0; i < 4; i++) ck.sp.push(enc(x + Math.cos(i * 1.6 + k) * 0.1), enc(y + Math.sin(i * 1.6 + k) * 0.1), (i + k) % 5); });
  return ck;
}

/** A simple white outline: how grandma finishes the cookies you didn't decorate. */
export function plainDeco(s: ShapeId, b: number): Cookie {
  const pts = SHAPES[s], step = Math.max(1, Math.floor(pts.length / 24));
  const o = [0];
  for (let i = 0; i <= pts.length; i += step) { const [x, y] = pts[i % pts.length]; o.push(enc(x * 0.78), enc(y * 0.78)); }
  return { s, b, i: [o], sp: [], d: [] };
}

/** Do two cookies (centers a, b; radius R) overlap? Vertices + edge midpoints against the other polygon. */
export function overlaps(a: { id: ShapeId; lx: number; ly: number }, b: { id: ShapeId; lx: number; ly: number }, R: number): boolean {
  if (Math.hypot(a.lx - b.lx, a.ly - b.ly) > R * 2.6) return false;
  const hit = (p: typeof a, q: typeof a) => {
    const v = SHAPES[p.id];
    return v.some(([x, y], i) => {
      const [u, w] = v[(i + 1) % v.length];
      return [0, 0.5].some((t) => inside(q.id, ((x + (u - x) * t) * R * 1.05 + p.lx - q.lx) / R, ((y + (w - y) * t) * R * 1.05 + p.ly - q.ly) / R));
    }) || inside(q.id, (p.lx - q.lx) / R, (p.ly - q.ly) / R);
  };
  return hit(a, b) || hit(b, a);
}

/** Does the shape lie on an elliptic sheet of dough? */
export const onSheet = (id: ShapeId, lx: number, ly: number, R: number, rx: number, ry: number): boolean =>
  SHAPES[id].every(([x, y]) => ((x * R + lx) / (rx * 0.97)) ** 2 + ((y * R + ly) / (ry * 0.97)) ** 2 <= 1);

export { areaOf };
