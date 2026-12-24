/** «ЛЕСНАЯ ПОЧТА» — pure data and rules, no Phaser: regions, chapters of the story, gear, trust, save, quality. */
export type RegionId = 'birch' | 'ravine' | 'river' | 'pines' | 'ridge';
export const REGIONS: readonly RegionId[] = ['birch', 'ravine', 'river', 'pines', 'ridge'];
export type Who = 'petrovna' | 'vaska' | 'alyona' | 'mikhalych' | 'kolya' | 'moroz' | 'hedgehog' | 'owl' | 'hare' | 'bear' | 'fox' | 'silent';
/** glass = no bumps, no hard landings · pies = keep moving · wire = against the clock · kitten = rock it with your swing */
export type Cargo = 'letter' | 'glass' | 'pies' | 'wire' | 'kitten';
export interface Stop { who: Who; cargo: Cargo }
export interface Chapter { stops: Stop[]; len: number }
const s = (q: string): Stop[] => q.split(' ').map((w) => { const [who, cargo] = w.split(':'); return { who: who as Who, cargo: (cargo ?? 'letter') as Cargo }; });

/** three days of post per region; the last stop is the end of the trail and brings the reply (i18n `re.<region>.<n>`) */
export const CHAPTERS: Record<RegionId, Chapter[]> = {
  birch: [
    { len: 980, stops: s('petrovna vaska hare mikhalych') },
    { len: 1300, stops: s('hedgehog vaska alyona petrovna mikhalych:pies') },
    { len: 1400, stops: s('hare petrovna fox vaska alyona:kitten') },
  ],
  ravine: [
    { len: 1300, stops: s('fox vaska owl alyona:glass') },
    { len: 1400, stops: s('hare mikhalych:wire alyona fox owl') },
    { len: 1500, stops: s('owl hedgehog alyona vaska petrovna:kitten') },
  ],
  river: [
    { len: 1350, stops: s('kolya fox alyona hare kolya:pies') },
    { len: 1450, stops: s('vaska kolya:wire hare fox petrovna:glass') },
    { len: 1500, stops: s('alyona hare mikhalych fox kolya:kitten') },
  ],
  pines: [
    { len: 1350, stops: s('owl mikhalych hedgehog bear') },
    { len: 1450, stops: s('fox hedgehog:glass owl mikhalych bear:pies') },
    { len: 1500, stops: s('hedgehog owl petrovna:wire fox hedgehog:kitten') },
  ],
  ridge: [
    { len: 1400, stops: s('mikhalych fox owl silent') },
    { len: 1500, stops: s('hare owl:wire mikhalych fox silent:glass') },
    { len: 1650, stops: s('petrovna vaska alyona kolya hedgehog mikhalych moroz') },
  ],
};
export const TOTAL = REGIONS.length * 3;

export type Gear = 'skis' | 'harness' | 'bag' | 'bell' | 'lamp';
export const GEAR: readonly Gear[] = ['skis', 'harness', 'bag', 'bell', 'lamp'];
export const GEAR_MAX = 3;
export const price = (level: number): number => [30, 75, 140][level] ?? 0;

/** things you may meet once in a while; each one is a postage stamp in the album */
export const STAMPS = ['hare', 'finch', 'fox', 'elk', 'owl', 'comet', 'aurora', 'moroz'] as const;
export type Stamp = (typeof STAMPS)[number];

export const TRUST = [0, 14, 34, 60, 90];
export const trustLevel = (t: number): number => { let l = 0; TRUST.forEach((q, i) => { if (t >= q) l = i; }); return l; };

export interface MailSave {
  /** replies received per region, 0…3 */
  mail: Partial<Record<RegionId, number>>;
  cones: number; gear: Record<Gear, number>; trust: number; stamps: Partial<Record<Stamp, number>>; rides: number;
  /** endless night post: most letters in one night */
  night: number; stars: Record<string, number>; seen: Record<string, 1>;
}
const n = (v: unknown, d = 0, max = 1e6): number => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(max, v)) : d);
/** Reads any older save too: the ski-race version keeps nothing but its forest encounters, which become stamps. */
export function readSave(raw: unknown): MailSave {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>, m = o.mail && typeof o.mail === 'object' ? o.mail : {}, g = o.gear ?? {}, st = o.stamps ?? o.met ?? {};
  const out: MailSave = { mail: {}, cones: Math.round(n(o.cones)), gear: { skis: 0, harness: 0, bag: 0, bell: 0, lamp: 0 }, trust: n(o.trust, 0, 100), stamps: {}, rides: n(o.rides), night: n(o.night), stars: {}, seen: {} };
  for (const r of REGIONS) out.mail[r] = Math.round(n(m[r], 0, 3));
  for (const k of GEAR) out.gear[k] = Math.round(n(g[k], 0, GEAR_MAX));
  for (const k of STAMPS) if (n(st[k])) out.stamps[k] = n(st[k]);
  if (o.stars && typeof o.stars === 'object') for (const [k, v] of Object.entries(o.stars)) out.stars[k] = n(v, 0, 3);
  if (o.seen && typeof o.seen === 'object') for (const k of Object.keys(o.seen)) out.seen[k] = 1;
  return out;
}
export const replies = (v: MailSave): number => REGIONS.reduce((a, r) => a + (v.mail[r] ?? 0), 0);
/** the next region opens after two replies from the one before it */
export const isOpen = (v: MailSave, r: RegionId): boolean => { const i = REGIONS.indexOf(r); return i === 0 || (v.mail[REGIONS[i - 1]] ?? 0) >= 2; };
export const nightOpen = (v: MailSave): boolean => (v.mail.birch ?? 0) >= 2;
/** the ride the big button offers: the furthest open region with a letter left */
export function suggest(v: MailSave): { region: RegionId; n: number } {
  for (let i = REGIONS.length - 1; i >= 0; i--) { const r = REGIONS[i]; if (isOpen(v, r) && (v.mail[r] ?? 0) < 3) return { region: r, n: v.mail[r] ?? 0 }; }
  return { region: 'ridge', n: 2 };
}

export interface Summary { stops: number; hit: number; perfect: number; cargo: number; falls: number; cones: number; conesMax: number }
export function quality(r: Summary): number {
  const k = Math.max(1, r.stops), q = 0.46 * (r.hit / k) + 0.16 * Math.min(1, r.perfect / Math.max(1, k * 0.6)) + 0.14 * r.cargo + 0.1 * Math.min(1, r.cones / Math.max(1, r.conesMax * 0.55)) + 0.14 * Math.max(0, 1 - r.falls / 5);
  return Math.max(0, Math.min(1, q));
}
export const starsOf = (q: number): 1 | 2 | 3 => (q >= 0.84 ? 3 : q >= 0.5 ? 2 : 1);
