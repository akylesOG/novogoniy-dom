import type { Pose, SpeciesId } from './animals';

/** Animation: keyed poses (missing channel = 0) + little sine layers. Everything is a pure function of time. */
export type Key = [t: number, pose: Pose];
export interface Moment { id: string; /** window */ a: number; b: number; /** best instant and how wide "perfect" is */ peak: number; tol: number }
export interface Show { dur: number; keys: Key[]; front: [number, boolean][]; ev: [number, string][]; moments: Moment[]; add?: (t: number, p: Pose) => void }

const S = Math.sin, PI2 = Math.PI * 2;
const on = (t: number, a: number, b: number, e = 0.15) => Math.max(0, Math.min(1, (t - a) / e, (b - t) / e));
const plus = (p: Pose, k: string, v: number) => { p[k] = (p[k] ?? 0) + v; };

export function sample(keys: Key[], t: number): Pose {
  let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
  const A = keys[i], B = keys[Math.min(i + 1, keys.length - 1)], d = B[0] - A[0], k = d > 0 ? Math.max(0, Math.min(1, (t - A[0]) / d)) : 0, u = k * k * (3 - 2 * k), out: Pose = {};
  for (const c of new Set([...Object.keys(A[1]), ...Object.keys(B[1])])) { const z = c.endsWith('.s') || c.endsWith('.sx') || c.endsWith('.sy') ? 1 : 0, a = A[1][c] ?? z, b = B[1][c] ?? z; out[c] = c.endsWith('.on') ? a : a + (b - a) * u; }
  return out;
}
export const lerpPose = (a: Pose, b: Pose, k: number): Pose => { const o: Pose = {}; for (const c of new Set([...Object.keys(a), ...Object.keys(b)])) { const z = c.endsWith('.s') || c.endsWith('.sx') || c.endsWith('.sy') ? 1 : 0; o[c] = c.endsWith('.on') ? (k > 0.5 ? b[c] ?? 0 : a[c] ?? 0) : (a[c] ?? z) + ((b[c] ?? z) - (a[c] ?? z)) * k; } return o; };

const crouch = (k: number): Pose => ({ 'body.y': 26 * k, body: 5 * k, nf: -34 * k, nfl: 56 * k, ff: -30 * k, ffl: 52 * k, nh: -26 * k, nhl: 44 * k, fh: -22 * k, fhl: 40 * k, neck: 26 * k, head: 8 * k });
const SIT: Pose = { body: -30, 'body.y': 24, nh: -62, nhl: 92, fh: -58, fhl: 88, nf: 6, nfl: -2, ff: 2, t1: 20, neck: -14 };

/** what it does while it feels safe; t in seconds */
export function calm(sp: SpeciesId, t: number): Pose {
  const n = S(t * 9) * on((t % 3.4), 0.2, 2.4), slow = S(t * 1.1);
  switch (sp) {
    case 'leshy': return {};
    case 'hare': return { neck: 24, head: 24 + n * 5, ear1: -12 + slow * 6, ear2: -8 - slow * 4, 'nf': -8 };
    case 'squirrel': return { head: 14 + n * 5, nf: n * 4, ff: n * 4, 'cone.on': 1, body: 4 };
    case 'elk': return { neck: 30 + slow * 4, head: 34 + n * 3, ear1: slow * 14, ear2: -slow * 10, 'body.x': slow * 2 };
    case 'badger': return { neck: 24, head: 20 + n * 6, nf: n * 16, nfl: -Math.abs(n) * 14, body: 4 };
    case 'lynx': return { ...crouch(0.55), neck: 28, head: 12 + n * 5, wag: 0.4 };
    default: return { neck: 62, head: 46 + n * 6, body: 6, 'body.y': 6, nf: -12, nfl: 20, ear1: slow * 8 };
  }
}
/** half a second of warning: the ears go up first */
export const tell = (sp: SpeciesId, t: number): Pose => { if (sp === 'leshy') return {}; const c = calm(sp, 0), w = S(t * 34) * 9; return { ...c, neck: (c.neck ?? 0) * 0.5, head: (c.head ?? 0) * 0.35, ear1: 12 + w, ear2: 14 - w, 'cone.on': c['cone.on'] ?? 0 }; };
export const watch = (sp: SpeciesId, t: number, fear: number): Pose => { if (sp === 'leshy') return {}; const tr = fear > 0.6 ? S(t * 40) * (fear - 0.6) * 4 : 0; const b: Pose = { neck: -10 - fear * 8, face: S(t * 0.9) * 5 + tr, ef1: -4 - fear * 8, ef2: 4 + fear * 8, wag: 0.1, 'body.x': tr, 'body.y': fear * 6 }; if (sp === 'squirrel') b['cone.on'] = 1; if (sp === 'hare') { b.body = -14 - fear * 14; } return b; };

export function gallop(sp: SpeciesId, t: number): Pose {
  const f = sp === 'elk' ? 1.5 : sp === 'badger' ? 2.6 : 2.3, a = t * PI2 * f, c = S(a), q = Math.cos(a);
  if (sp === 'leshy') return { 'nh.on': 1, 'fh.on': 1, 'body.y': -16, body: c * 9, 'nh.y': Math.min(0, c) * 18, 'fh.y': Math.min(0, -c) * 18 };
  if (sp === 'grouse') return { root: -18, nf: 34 + S(t * 46) * 52, ff: 30 + S(t * 46) * 52, neck: 10, head: 14 };
  if (sp === 'elk') return { nf: c * 26, nfl: Math.max(0, q) * 40, ff: -c * 26, ffl: Math.max(0, -q) * 40, nh: -c * 24, nhl: Math.max(0, -q) * 34, fh: c * 24, fhl: Math.max(0, q) * 34, 'body.y': Math.abs(q) * -8, neck: -6 + q * 3, head: -14 };
  if (sp === 'hare') return { body: 14 + c * 20, nh: 10 + c * 46, nhl: 30 + c * 52, fh: 2 + c * 46, fhl: 22 + c * 52, nf: -30 - c * 52, ff: -20 - c * 52, 'root.y': -Math.max(0, q) * 34, neck: 18, head: 6 - c * 8, ear1: -52, ear2: -56 };
  if (sp === 'squirrel') return { body: 62 + c * 16, 'body.y': 4, nh: 24 + c * 50, nhl: 20 + c * 50, fh: 16 + c * 50, fhl: 14 + c * 46, nf: -20 - c * 44, nfl: 40, ff: -14 - c * 44, ffl: 40, neck: 34, head: 4 - c * 8, t1: -26 - c * 14, t2: -34, t3: -16, 'root.y': -Math.max(0, q) * 30 };
  return { body: c * 9, 'root.y': -Math.max(0, q) * 20, nf: -c * 48 - 6, nfl: Math.max(0, q) * 46, ff: -S(a - 0.6) * 48, ffl: Math.max(0, Math.cos(a - 0.6)) * 46, nh: c * 46 + 4, nhl: Math.max(0, -q) * 30, fh: S(a - 0.5) * 46, fhl: Math.max(0, -Math.cos(a - 0.5)) * 30, neck: 10, head: 4 - c * 6, t1: -14, t2: -c * 12, t3: -c * 14, ear1: -22, ear2: -24 };
}

const FOX: Show = {
  dur: 9,
  keys: [[0, calm('fox', 0)], [0.5, { neck: -8, head: -10 }], [1, { neck: 10, head: 26, ear1: 14, ear2: 16 }], [1.5, crouch(0.9)], [2.2, { ...crouch(1.15), 'root.x': -14 }], [2.4, { root: -34, 'root.y': -46, 'root.x': 0, nh: 40, nhl: 10, fh: 34, fhl: 10, nf: -30, nfl: 60, ff: -30, ffl: 60, t1: 10 }],
    [2.75, { root: 6, 'root.y': -196, 'root.x': 24, nh: 46, nhl: 20, fh: 40, fhl: 20, nf: 14, nfl: 66, ff: 20, ffl: 60, neck: 30, head: 34, t1: 30, t2: 10 }], [3.0, { root: 66, 'root.y': -120, 'root.x': 0, nh: 30, fh: 20, nf: -40, ff: -34, neck: 10, head: 10, t1: 24 }],
    [3.14, { root: 92, 'root.y': 6, 'root.x': -74, nh: 14, fh: -10, t1: 40, t2: 10 }], [5.3, { root: 94, 'root.y': 10, 'root.x': -74, nh: 14, fh: -10, t1: 40, t2: 10 }], [5.6, { root: 30, 'root.y': -60, 'root.x': -20, nf: -20, ff: -20 }], [5.9, { ...SIT, 'root.x': 0 }], [9, { ...SIT, 'root.x': 0 }]],
  front: [[0, false], [5.9, true]], ev: [[1.0, 'squeak'], [2.35, 'leap'], [3.1, 'plunge'], [5.4, 'burst'], [5.9, 'nosecap'], [6.1, 'mouse']],
  moments: [{ id: 'dive', a: 2.4, b: 3.12, peak: 2.76, tol: 0.2 }, { id: 'stuck', a: 3.3, b: 5.35, peak: 4.3, tol: 0.8 }],
  add: (t, p) => { const w = on(t, 1.5, 2.25), k = on(t, 3.3, 5.3); plus(p, 'body', S(t * 26) * 2.6 * w); plus(p, 't1', S(t * 26) * 14 * w + S(t * 15) * 16 * k); plus(p, 'nh', S(t * 19) * 26 * k); plus(p, 'nhl', S(t * 19 + 1) * 26 * k); plus(p, 'fh', -S(t * 19) * 26 * k); plus(p, 'fhl', S(t * 19 + 2) * 26 * k); plus(p, 'face', S(t * 38) * 14 * on(t, 7.4, 7.9)); },
};
const UP: Pose = { body: -64, 'body.y': 2, nf: -40, ff: -34, neck: -14, head: -4, t1: 40 };
const HARE: Show = {
  dur: 9,
  keys: [[0, calm('hare', 0)], [1.1, calm('hare', 0)], [1.5, UP], [3.9, UP], [4.3, { body: -34, nf: -80, nfl: -50, ff: -70, ffl: -50 }], [4.6, { body: -44, neck: 16, head: 20, nf: -136, nfl: -30, ff: -122, ffl: -30, ear1: 66 }], [6, { body: -44, neck: 16, head: 26, nf: -118, nfl: -40, ff: -104, ffl: -40, ear1: 96 }], [7.2, { body: -44, neck: 16, head: 20, nf: -132, nfl: -30, ff: -120, ffl: -30, ear1: 40, ear2: 70 }], [7.8, {}], [9, {}]],
  front: [[0, false], [7.8, true]], ev: [[1.6, 'drum'], [2.1, 'drum'], [2.6, 'drum'], [3.1, 'drum'], [4.6, 'rub'], [5.4, 'rub'], [6.2, 'rub']],
  moments: [{ id: 'drum', a: 1.45, b: 3.95, peak: 2.6, tol: 0.9 }, { id: 'wash', a: 4.5, b: 7.3, peak: 5.9, tol: 0.9 }],
  add: (t, p) => { const d = on(t, 1.5, 3.9); plus(p, 'nf', S(t * 44) * 46 * d); plus(p, 'ff', -S(t * 44) * 46 * d); plus(p, 'body.y', Math.abs(S(t * 22)) * -3 * d); const w = on(t, 4.6, 7.2); plus(p, 'nf', S(t * 9) * 12 * w); plus(p, 'ff', S(t * 9) * 12 * w); plus(p, 'ear1', S(t * 9) * 16 * w); plus(p, 'head', S(t * 9) * 5 * w); },
};
const SQ: Show = {
  dur: 9,
  keys: [[0, calm('squirrel', 0)], [1.9, calm('squirrel', 0)], [2.2, { 'cone.on': 1, neck: -8 }], [2.9, { 'cone.on': 1, neck: -8 }], [3.2, { body: 72, 'body.y': 10, head: 58, neck: 60, nf: 36, ff: 28, nfl: 40, ffl: 40, t1: 60, t2: -40, 'cone.on': 1 }], [5.3, { body: 76, 'body.y': 12, head: 62, neck: 62, nf: 36, ff: 28, nfl: 40, ffl: 40, t1: 62, t2: -40 }], [5.7, { body: 40, head: 34, neck: 30, nf: 20, ff: 10, nfl: 30, ffl: 30, t1: 20 }], [6.5, { body: 40, head: 34, neck: 30, nf: 20, ff: 10, nfl: 30, ffl: 30, t1: 20 }], [6.8, { nf: -84, nfl: -40, face: 12, body: -6 }], [8.8, { nf: -84, nfl: -40, face: 12, body: -6 }], [9, {}]],
  front: [[0, false], [2.1, true], [2.9, false], [6.6, true]], ev: [[0.4, 'gnaw'], [1.2, 'gnaw'], [3.2, 'dig'], [3.8, 'dig'], [4.4, 'dig'], [5.8, 'pat'], [6.1, 'pat'], [6.4, 'pat'], [6.9, 'what']],
  moments: [{ id: 'hide', a: 3.1, b: 5.4, peak: 4.2, tol: 0.8 }, { id: 'forgot', a: 6.6, b: 8.8, peak: 7.6, tol: 0.8 }],
  add: (t, p) => { const d = on(t, 3.2, 5.3); plus(p, 'nf', S(t * 32) * 34 * d); plus(p, 'ff', -S(t * 32) * 34 * d); plus(p, 'body.y', S(t * 32) * 2 * d); plus(p, 't1', S(t * 16) * 8 * d); const q = on(t, 5.7, 6.5); plus(p, 'nf', Math.abs(S(t * 11)) * -34 * q); const f = on(t, 6.8, 8.8); plus(p, 'nfl', S(t * 24) * 16 * f); plus(p, 'face', S(t * 2.6) * 9 * f); if (t > 3.6) p['cone.on'] = 0; },
};
const ELK: Show = {
  dur: 9,
  keys: [[0, calm('elk', 0)], [0.7, { neck: 22, head: 40 }], [3.0, { neck: 22, head: 40, 'body.x': 6 }], [3.3, { neck: -2, head: 4 }], [3.5, { neck: 8, 'body.y': 10, face: 4 }], [5.8, { neck: -2 }], [6.1, { neck: 8 }], [7, { neck: -4 }], [9, { neck: -4 }]],
  front: [[0, false], [3.4, true]], ev: [[0.9, 'scrape'], [1.5, 'scrape'], [2.1, 'scrape'], [2.7, 'scrape'], [3.3, 'dump'], [6.1, 'shake'], [6.3, 'antler']],
  moments: [{ id: 'rub', a: 0.8, b: 3.05, peak: 1.9, tol: 0.8 }, { id: 'cap', a: 3.45, b: 6.05, peak: 4.8, tol: 0.95 }, { id: 'antler', a: 6.35, b: 8.8, peak: 7.4, tol: 0.9 }],
  add: (t, p) => { const r = on(t, 0.7, 3.0); plus(p, 'neck', S(t * 11) * 6 * r); plus(p, 'head', S(t * 11 + 0.6) * 9 * r); plus(p, 'body.x', S(t * 11) * 4 * r); const s = on(t, 6, 6.7); plus(p, 'face', S(t * 34) * 16 * s); if (t > 4.6 && t < 4.9) p.shut = 1; },
};
const LYNX: Show = {
  dur: 9,
  keys: [[0, SIT], [0.4, { ...SIT, nf: -70, nfl: -50, head: 34, neck: 10 }], [1.7, { ...SIT, nf: -70, nfl: -50, head: 34, neck: 10 }], [2.2, {}], [2.6, { body: 17, 'body.y': 24, nf: -66, nfl: -6, ff: -60, ffl: -6, nh: 10, fh: 8, neck: 22, head: -14, t1: 60 }], [4.4, { body: 20, 'body.y': 28, nf: -70, nfl: -6, ff: -64, ffl: -6, nh: 12, fh: 10, neck: 26, head: -18, t1: 66 }], [4.9, { ...crouch(0.9), head: -30 }], [5.3, { ...crouch(1.1), head: -40 }], [5.6, { body: -58, 'body.y': -34, nf: -130, nfl: -20, ff: -110, ffl: -10, nh: -20, nhl: 30, fh: -10, fhl: 20, neck: -10, head: -34 }], [7.2, { body: -60, 'body.y': -36, nf: -120, nfl: -20, ff: -140, ffl: -10, nh: -20, nhl: 30, fh: -10, fhl: 20, neck: -10, head: -34 }], [7.6, SIT], [9, SIT]],
  front: [[0, false], [7.7, true]], ev: [[0.6, 'lick'], [1.2, 'lick'], [2.6, 'purr'], [4.8, 'flake'], [5.6, 'swipe'], [6.3, 'swipe'], [7.8, 'flakenose']],
  moments: [{ id: 'stretch', a: 2.45, b: 4.6, peak: 3.5, tol: 0.8 }, { id: 'flake', a: 5.45, b: 7.3, peak: 6.3, tol: 0.7 }],
  add: (t, p) => { const l = on(t, 0.4, 1.7); plus(p, 'head', S(t * 10) * 9 * l); const s = on(t, 5.6, 7.2); plus(p, 'nf', S(t * 13) * 34 * s); plus(p, 'ff', -S(t * 13) * 34 * s); if (t > 2.7 && t < 4.3) p.shut = 1; },
};
const HOWL: Pose = { ...SIT, neck: -44, head: -58, ear1: -34, ear2: -38 };
const WOLF: Show = {
  dur: 9,
  keys: [[0, calm('wolf', 0)], [0.9, SIT], [1.5, HOWL], [4.4, HOWL], [4.8, SIT], [5.2, { ...SIT, body: -34, head: 22, neck: 6, nh: -112, nhl: 34 }], [7.3, { ...SIT, body: -34, head: 22, neck: 6, nh: -112, nhl: 34 }], [7.7, SIT], [9, SIT]],
  front: [[0, false], [7.8, true]], ev: [[1.6, 'howl'], [3.0, 'howl2'], [5.3, 'scratch'], [6, 'scratch'], [6.7, 'scratch']],
  moments: [{ id: 'howl', a: 1.45, b: 4.5, peak: 2.6, tol: 1.0 }, { id: 'scratch', a: 5.1, b: 7.4, peak: 6.2, tol: 0.9 }],
  add: (t, p) => { const h = on(t, 1.5, 4.4); plus(p, 'head', S(t * 3) * 4 * h); if (h > 0.3) p.shut = 1; const s = on(t, 5.2, 7.3); plus(p, 'nh', S(t * 42) * 13 * s); plus(p, 'nhl', S(t * 42) * 22 * s); plus(p, 'head', S(t * 42) * 4 * s); plus(p, 'ear1', S(t * 42) * 16 * s); if (s > 0.5) p.shut = 1; },
};
const BUM: Pose = { body: -76, 'body.y': -2, nh: -78, nhl: -8, fh: -70, fhl: -8, nf: -24, ff: -30, neck: 26, t1: 60 };
const BADGER: Show = {
  dur: 9,
  keys: [[0, calm('badger', 0)], [1.6, calm('badger', 0)], [2, { neck: -14 }], [2.5, { neck: -34, face: -12, 'maw.on': 1, 'maw.s': 0.5 }], [3.1, { neck: -40, face: -16, 'maw.on': 1, 'maw.s': 1.25 }], [3.9, { neck: -34, face: -10, 'maw.on': 1, 'maw.s': 0.8 }], [4.2, { neck: -6 }], [4.7, BUM], [7.6, BUM], [8.1, {}], [9, {}]],
  front: [[0, false], [1.9, true]], ev: [[0.4, 'dig'], [1, 'dig'], [2.5, 'yawn'], [4.6, 'plop'], [5, 'scratch'], [5.8, 'scratch'], [6.6, 'scratch']],
  moments: [{ id: 'yawn', a: 2.4, b: 4.0, peak: 3.1, tol: 0.5 }, { id: 'belly', a: 4.7, b: 7.6, peak: 6.1, tol: 1.0 }],
  add: (t, p) => { if (t > 2.6 && t < 3.9) p.shut = 1; const s = on(t, 4.8, 7.5); plus(p, 'nf', S(t * 17) * 26 * s); plus(p, 'nfl', S(t * 17 + 1) * 24 * s); plus(p, 'face', S(t * 2) * 8 * s); plus(p, 'nhl', S(t * 17) * 8 * s); if (t > 5.2 && t < 7) p.shut = 1; },
};
const EY = { 'eye1.on': 1, 'eye2.on': 1 }, ALL = { ...EY, 'beard.on': 1, 'nf.on': 1, 'ff.on': 1 }, WK = { 'eye1.on': 1, 'wk.on': 1, 'beard.on': 1, 'nf.on': 1, 'ff.on': 1 };
const LESHY: Show = {
  dur: 9,
  keys: [[0, {}], [1.5, {}], [1.6, { 'eye1.on': 1 }], [2.5, { 'eye1.on': 1 }], [2.6, EY], [3.4, { ...EY, body: -4 }], [4, ALL], [4.6, { ...ALL, nf: -50, body: 5 }], [4.7, { ...WK, nf: -50, body: 6 }], [6, { ...WK, nf: -50, body: 6 }], [6.1, { ...ALL, nf: -20 }], [6.6, { ...ALL, 'nh.on': 1, 'fh.on': 1, 'body.y': -16 }], [8, { ...ALL, 'nh.on': 1, 'fh.on': 1, 'body.y': -16 }], [8.2, {}], [9, {}]],
  front: [[0, false]], ev: [[1.6, 'creak'], [2.6, 'creak'], [4.0, 'leshy'], [4.7, 'wink'], [6.6, 'creak'], [7.1, 'step'], [7.4, 'step'], [7.7, 'step']],
  moments: [{ id: 'wink', a: 4.55, b: 6.1, peak: 5.3, tol: 0.6 }],
  add: (t, p) => { plus(p, 'nf', S(t * 13) * 22 * on(t, 4.6, 6.4)); const w = on(t, 6.6, 8); plus(p, 'body', S(t * 10) * 6 * w); plus(p, 'nh.y', Math.min(0, S(t * 10)) * 18 * w); plus(p, 'fh.y', Math.min(0, -S(t * 10)) * 18 * w); },
};
export const SHOWS: Record<Exclude<SpeciesId, 'grouse'>, Show> = { fox: FOX, hare: HARE, squirrel: SQ, elk: ELK, lynx: LYNX, wolf: WOLF, badger: BADGER, leshy: LESHY };
export const showPose = (sp: Exclude<SpeciesId, 'grouse'>, t: number): Pose => { const s = SHOWS[sp], p = sample(s.keys, t); s.add?.(t, p); return p; };
export const showFront = (sp: Exclude<SpeciesId, 'grouse'>, t: number): boolean => { let f = false; for (const [a, v] of SHOWS[sp].front) if (t >= a) f = v; return f; };
