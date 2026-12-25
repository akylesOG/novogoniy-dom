/** Everything that is only numbers and names: people, things, rides, the line up the mountain, tickets, the save. No Phaser. */
export type PersonId = 'granny' | 'petka' | 'baker' | 'cellist' | 'postman' | 'merchant' | 'sleeper' | 'singer' | 'tim' | 'tom' | 'snowman' | 'master';
export type ThingId = 'gift' | 'cake' | 'cello' | 'samovar' | 'goat' | 'bath' | 'ball' | 'fir' | 'mandarin' | 'cat';
export type Id = PersonId | ThingId;
export const PEOPLE: readonly PersonId[] = ['granny', 'petka', 'baker', 'cellist', 'postman', 'merchant', 'sleeper', 'singer', 'tim', 'tom', 'snowman', 'master'];
export const isPerson = (id: string): id is PersonId => (PEOPLE as readonly string[]).includes(id);
/** what somebody dreams of on the way up */
export type Wish = { k: 'wild' | 'calm' | 'sleep' | 'view' } | { k: 'near' | 'far'; to: Id } | { k: 'whole'; to: ThingId };
export type Feature = 'none' | 'windF' | 'windB' | 'ice' | 'meet' | 'cloud' | 'birds' | 'view';
export type Sky = 'day' | 'dusk' | 'night' | 'dawn';
export interface Ride { id: string; cast: Id[]; wishes: Partial<Record<PersonId, Wish>>; way: Feature[]; sky: Sky; gala?: boolean; free?: boolean }
const near = (to: Id): Wish => ({ k: 'near', to }), far = (to: Id): Wish => ({ k: 'far', to }), whole = (to: ThingId): Wish => ({ k: 'whole', to }), wild: Wish = { k: 'wild' }, calm: Wish = { k: 'calm' };

export const RIDES: readonly Ride[] = [
  { id: 'first', cast: ['petka', 'gift', 'gift', 'gift'], wishes: { petka: wild }, way: ['none', 'none', 'birds', 'none', 'view', 'none', 'meet', 'none'], sky: 'day' },
  { id: 'tea', cast: ['granny', 'samovar', 'baker', 'cake'], wishes: { granny: calm, baker: whole('cake') }, way: ['none', 'none', 'view', 'meet', 'none', 'birds', 'windB', 'none'], sky: 'dusk' },
  { id: 'cello', cast: ['cellist', 'cello', 'petka', 'ball'], wishes: { cellist: near('cello'), petka: wild }, way: ['none', 'windF', 'none', 'cloud', 'windB', 'birds', 'none', 'view', 'none'], sky: 'night' },
  { id: 'goat', cast: ['goat', 'granny', 'baker', 'cake', 'fir'], wishes: { granny: calm, baker: far('goat') }, way: ['none', 'ice', 'meet', 'windF', 'none', 'view', 'ice', 'birds', 'none'], sky: 'dawn' },
  { id: 'love', cast: ['postman', 'bath', 'baker', 'merchant', 'gift'], wishes: { postman: near('baker'), merchant: calm }, way: ['none', 'cloud', 'windB', 'birds', 'ice', 'none', 'view', 'meet', 'none'], sky: 'dusk' },
  { id: 'twins', cast: ['tim', 'ball', 'cello', 'tom', 'merchant'], wishes: { tim: far('tom'), tom: far('tim'), merchant: near('cello') }, way: ['none', 'windF', 'ice', 'meet', 'none', 'cloud', 'windB', 'view', 'none'], sky: 'night' },
  { id: 'opera', cast: ['singer', 'sleeper', 'snowman', 'samovar', 'cat'], wishes: { singer: wild, sleeper: { k: 'sleep' }, snowman: far('samovar') }, way: ['none', 'windB', 'birds', 'cloud', 'ice', 'windF', 'none', 'meet', 'view', 'none'], sky: 'night' },
  { id: 'master', cast: ['master', 'cat', 'samovar'], wishes: { master: { k: 'view' } }, way: ['none', 'meet', 'birds', 'cloud', 'none', 'view', 'windB', 'none'], sky: 'dawn' },
  { id: 'gala', cast: ['master', 'granny', 'petka', 'fir', 'cake', 'gift'], wishes: { granny: near('master'), petka: wild, master: near('granny') }, way: ['none', 'birds', 'meet', 'ice', 'cloud', 'meet', 'none', 'view', 'none'], sky: 'night', gala: true },
];
export const STORY = 8;
const rng = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export { rng };
/** the ride of the day: another company, another sky */
export function dailyRide(seed: number): Ride {
  const r = rng(seed + 5), pick = <T>(a: T[]): T => a.splice(Math.floor(r() * a.length), 1)[0], cast: Id[] = [], wishes: Ride['wishes'] = {};
  const sets: (() => void)[] = [
    () => { cast.push('cellist', 'cello'); wishes.cellist = near('cello'); }, () => { cast.push('baker', 'cake'); wishes.baker = whole('cake'); }, () => { cast.push('petka'); wishes.petka = wild; }, () => { cast.push('singer'); wishes.singer = wild; },
    () => { cast.push('sleeper'); wishes.sleeper = { k: 'sleep' }; }, () => { cast.push('tim', 'tom'); wishes.tim = far('tom'); wishes.tom = far('tim'); }, () => { cast.push('granny'); wishes.granny = calm; }, () => { cast.push('merchant'); wishes.merchant = calm; }, () => { cast.push('snowman', 'samovar'); wishes.snowman = far('samovar'); },
  ];
  while (cast.length < 4) pick(sets)(); const extra: ThingId[] = ['goat', 'ball', 'bath', 'gift', 'fir', 'cat', 'mandarin']; cast.push(pick(extra)); if (cast.length < 6) cast.push(pick(extra));
  const f: Feature[] = ['windF', 'windB', 'ice', 'meet', 'cloud', 'birds', 'view'], way: Feature[] = ['none']; for (let i = 0; i < 6; i++) { way.push(pick(f)); if (i === 2) way.push('none'); } way.push('none');
  return { id: 'daily', cast, wishes, way, sky: (['day', 'dusk', 'night', 'dawn'] as const)[Math.floor(r() * 4)] };
}
export const FREE: Ride = { id: 'free', cast: ['petka', 'bath', 'ball', 'goat', 'gift', 'gift', 'cat'], wishes: {}, way: Array.from({ length: 40 }, (_, i): Feature => (['none', 'birds', 'none', 'meet', 'view'] as const)[i % 5]), sky: 'dusk', free: true };

/** how big and how heavy (game units) */
export const BODY: Record<Id, { w: number; h: number; m: number; fr: number; kind: 'person' | 'box' | 'ball' | 'bath' }> = {
  granny: { w: 82, h: 166, m: 1.2, fr: 0.46, kind: 'person' }, petka: { w: 69, h: 139, m: 0.8, fr: 0.36, kind: 'person' }, baker: { w: 82, h: 184, m: 1.3, fr: 0.44, kind: 'person' }, cellist: { w: 74, h: 188, m: 1.2, fr: 0.42, kind: 'person' }, postman: { w: 74, h: 186, m: 1.2, fr: 0.42, kind: 'person' }, merchant: { w: 79, h: 184, m: 1.6, fr: 0.46, kind: 'person' }, sleeper: { w: 77, h: 181, m: 1.3, fr: 0.36, kind: 'person' }, singer: { w: 87, h: 193, m: 1.6, fr: 0.44, kind: 'person' }, tim: { w: 67, h: 139, m: 0.8, fr: 0.38, kind: 'person' }, tom: { w: 67, h: 139, m: 0.8, fr: 0.38, kind: 'person' }, snowman: { w: 82, h: 151, m: 1.2, fr: 0.34, kind: 'person' }, master: { w: 77, h: 186, m: 1.3, fr: 0.48, kind: 'person' },
  gift: { w: 77, h: 57, m: 0.35, fr: 0.42, kind: 'box' }, cake: { w: 104, h: 97, m: 0.7, fr: 0.4, kind: 'box' }, cello: { w: 72, h: 196, m: 0.7, fr: 0.36, kind: 'box' }, samovar: { w: 72, h: 94, m: 0.9, fr: 0.5, kind: 'box' }, goat: { w: 116, h: 96, m: 1.2, fr: 0.44, kind: 'person' }, bath: { w: 184, h: 94, m: 2.2, fr: 0.05, kind: 'bath' }, ball: { w: 94, h: 94, m: 0.6, fr: 0.4, kind: 'ball' }, fir: { w: 77, h: 161, m: 0.8, fr: 0.44, kind: 'box' }, mandarin: { w: 35, h: 35, m: 0.12, fr: 0.4, kind: 'ball' }, cat: { w: 77, h: 55, m: 0.5, fr: 0.6, kind: 'person' },
};

// ───────────────────────────── the line ─────────────────────────────
export interface Mark { k: Exclude<Feature, 'none'>; x: number; x0: number; x1: number }
export const SPAN = 2300, FIRST = 1100, SLOPE = 0.27, SAG = 118;
/** a sagging rope from mast to mast, always uphill. y grows downwards */
export class Line {
  readonly masts: number[] = []; readonly marks: Mark[] = []; readonly end: number;
  constructor(ride: Ride) {
    let x = FIRST; for (const f of ride.way) { this.masts.push(x); const l = SPAN + (f === 'cloud' ? 500 : f === 'none' ? -500 : 0), m = x + l * 0.55; if (f !== 'none') { const w = { ice: 330, cloud: 760, view: 130, meet: 700, birds: 60, windF: 420, windB: 420 }[f]; this.marks.push({ k: f, x: m, x0: m - w, x1: m + w }); } x += l; } this.masts.push(x); this.end = x + 760;
  }
  private seg(x: number): [number, number] { let a = -300, b = this.end + 420; for (const m of this.masts) { if (m <= x) a = m; else { b = m; break; } } return [a, b]; }
  y(x: number): number { const [a, b] = this.seg(x), t = (x - a) / (b - a), l = Math.min(1, (b - a) / SPAN); return -SLOPE * x + SAG * l * 4 * t * (1 - t); }
  slope(x: number): number { const [a, b] = this.seg(x), t = (x - a) / (b - a), l = Math.min(1, (b - a) / SPAN); return -SLOPE + (SAG * l * 4 * (1 - 2 * t)) / (b - a); }
  next(x: number): number { return this.masts.find((m) => m > x) ?? 1e9; }
}

// ───────────────────────────── driving ─────────────────────────────
export const VMAX = 470, PIVOT = 96, OM2 = 5.6;
/** The cabin on its rope: speed follows the lever, the swing follows the speed. All of the feel is in these few lines. */
export class Drive {
  x = 0; v = 0; lever = 0; r = 0; w = 0; acc = 0; slip = 0; wind = 0;
  constructor(readonly end: number, readonly damp = 0.24) {}
  /** off = how far the load leans to one side (−1…1), ice = wheels on ice */
  step(dt: number, off: number, ice: boolean, free = false): void {
    const want = this.lever * VMAX, left = this.end + 46 - this.x; let a = Math.max(-330, Math.min(330, (want - this.v) * 1.9)); if (want < 2 && this.v < 14) a = -this.v * 6;
    if (ice) { const hard = Math.abs(want - this.v) > 120 || (this.lever > 0.7 && this.v > 250); this.slip += ((hard ? 1 : 0) - this.slip) * Math.min(1, dt * (hard ? 9 : 3)); a = a * (1 - 0.94 * this.slip) - (this.slip > 0.5 ? this.v * 0.5 : 0); } else this.slip = Math.max(0, this.slip - dt * 4);
    if (!free && left < 120) { const top = Math.max(0, left) * 3.4; if (this.v > top) a = Math.min(a, (top - this.v) * 7); }
    a = Math.max(-1100, Math.min(420, a)); this.v = Math.max(0, this.v + a * dt); this.x += this.v * dt; this.acc += (a - this.acc) * Math.min(1, dt * 14);
    const eq = this.acc / 980 + this.wind + off * 0.2, n = 2; for (let i = 0; i < n; i++) { this.w += (-OM2 * Math.sin(this.r) + OM2 * eq * Math.cos(this.r) - this.damp * this.w) * (dt / n); if (Math.abs(this.r) > 0.5) this.w -= (Math.abs(this.r) - 0.5) * Math.sign(this.r) * 60 * (dt / n); this.r += this.w * (dt / n); }
  }
}

// ───────────────────────────── the workshop, tickets, save ─────────────────────────────
export const COLOURS = [0xc8322e, 0x1f7a78, 0xe0a030, 0x2a4a9a, 0x7a3a8a, 0x3a7a42, 0xe07a8c, 0xf0e6d6] as const;
export type Dress = 'garland' | 'wreath' | 'curtains' | 'stars'; export type Gear = 'springs' | 'carpet' | 'sand' | 'stove';
export const DRESS: readonly Dress[] = ['garland', 'wreath', 'curtains', 'stars'], GEAR: readonly Gear[] = ['springs', 'carpet', 'sand', 'stove'];
export const PRICE: Record<Dress | Gear | 'colour' | 'cabin1' | 'cabin2', number> = { garland: 2, wreath: 2, curtains: 3, stars: 3, springs: 4, carpet: 3, sand: 3, stove: 5, colour: 1, cabin1: 5, cabin2: 9 };
export interface Cabin { c: number; has: Dress[]; cols: number[] }
export interface Shot { r: string; c: number; has: Dress[]; k: 'air' | 'view'; th: number; al: number; b: [Id, number, number, number, number, number][] }
export interface Save { done: number; runs: number; tickets: number; best: Record<string, number>; cabins: Cabin[]; cur: number; gear: Gear[]; shots: Shot[]; gala: boolean; taught: number }
type Any = Record<string, unknown>; const obj = (v: unknown): Any => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Any) : {}), num = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d), arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export function readSave(raw: unknown): Save {
  const o = obj(raw), cabins = arr(o.cabins).slice(0, 3).map((v): Cabin => { const q = obj(v), n = COLOURS.length - 1; return { c: Math.floor(num(q.c, 0, n, 0)), has: DRESS.filter((d) => arr(q.has).includes(d)), cols: [...new Set([0, ...arr(q.cols).filter((k): k is number => typeof k === 'number' && k >= 0 && k <= n)])] }; }); if (!cabins.length) cabins.push({ c: 0, has: [], cols: [0] });
  const best: Record<string, number> = {}; for (const [k, v] of Object.entries(obj(o.best))) best[k] = num(v, 0, 3, 0);
  const shots = arr(o.shots).flatMap((v): Shot[] => { const q = obj(v), b = arr(q.b).filter((e): e is Shot['b'][0] => Array.isArray(e) && typeof e[0] === 'string' && e[0] in BODY && e.slice(1, 6).every((n) => typeof n === 'number' && Number.isFinite(n)) && e.length >= 6); return typeof q.r === 'string' && b.length ? [{ r: q.r, c: Math.floor(num(q.c, 0, COLOURS.length - 1, 0)), has: DRESS.filter((d) => arr(q.has).includes(d)), k: q.k === 'view' ? 'view' : 'air', th: num(q.th, -1, 1, 0), al: num(q.al, 0, 1, 0), b }] : []; }).slice(-12);
  return { done: Math.floor(num(o.done, 0, RIDES.length, 0)), runs: Math.floor(num(o.runs, 0, 1e6, 0)), tickets: Math.floor(num(o.tickets, 0, 9999, 0)), best, cabins, cur: Math.floor(num(o.cur, 0, cabins.length - 1, 0)), gear: GEAR.filter((g) => arr(o.gear).includes(g)), shots, gala: o.gala === true, taught: Math.floor(num(o.taught, 0, 1e6, 0)) };
}
/** with the shape the living mountain reads */
export const toState = (s: Save): unknown => ({ ...s, mountain: { cabins: s.runs ? s.cabins.map((q, i) => ({ c: COLOURS[q.c], dress: q.has.length / DRESS.length, gifts: s.done > 0, folk: Math.max(1, Math.min(3, s.done - i * 2)) })) : [], lights: Math.min(1, s.done / RIDES.length) } });
/** 0…1 from the hearts of the passengers */
export const grade = (happy: number, all: number): number => (all ? 0.25 + 0.75 * (happy / all) : 0.6);
export const starsFor = (q: number): 1 | 2 | 3 => (q >= 0.95 ? 3 : q >= 0.6 ? 2 : 1);
