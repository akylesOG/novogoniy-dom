import { guest, GUESTS, NIGHTS, everyone, SPOTS, spotOf, type Id, type NightDef, type Room, type Spot, type Step, type Up, type Wish } from './data';

/** The rules of the hut. ONE rule for everything between people: «near» = in the same room. Pure, so that nights can be proved solvable. */
export interface House { at: Partial<Record<Id, string>>; logs: number; shutter: boolean; door: boolean; up: readonly Up[]; soup: Set<Id>; blanket: Set<Id>; scarf: Set<Id>; wet: Set<Id>; /** the goat has eaten the songs / the map */ ate: Set<string>; peace: boolean; /** where the cat is: a room, and on whose lap */ cat: Room | null; lap: Id | null }
export const newHouse = (up: readonly Up[]): House => ({ at: {}, logs: 2, shutter: false, door: false, up, soup: new Set(), blanket: new Set(), scarf: new Set(), wet: new Set(), ate: new Set(), peace: false, cat: null, lap: null });

export const spots = (up: readonly Up[]): Spot[] => SPOTS.filter((s) => !s.need || up.includes(s.need));
export const roomOf = (h: House, id: Id): Room | null => { const s = h.at[id]; return s ? spotOf(s).room : null; };
export const mates = (h: House, r: Room | null, but?: Id): Id[] => (r ? (Object.keys(h.at) as Id[]).filter((q) => q !== but && roomOf(h, q) === r) : []);

/** warmth of a place, 0 icy … 3 hot */
export function heat(h: House, s: Spot, who?: Id): number {
  let t = s.t[Math.max(0, Math.min(2, h.logs - 1))]; if (h.logs < 1) t = Math.max(0, t - 1);
  if (s.room === 'cellar' && h.up.includes('stove2')) t += 2; if (s.room === 'up' && h.shutter) t -= 1; if (s.room === 'hall' && h.door) t -= 1;
  const m = mates(h, s.room, who); if (m.includes('dog') || m.includes('valera')) t += 1; if (m.includes('moroz')) t -= 1; return Math.max(0, Math.min(3, t));
}
/** what this guest feels there: soup, blanket, scarf, a cat on the knees; wet clothes steal one */
export const feels = (h: House, id: Id, s: Spot): number => heat(h, s, id) + (h.soup.has(id) ? 1 : 0) + (h.blanket.has(id) ? 1 : 0) + (h.scarf.has(id) ? 1 : 0) + (h.lap === id ? 1 : 0) - (h.wet.has(id) ? 1 : 0);

export function noisy(h: House, id: Id): boolean { return id === 'potap' || (id === 'gosha' && !h.ate.has('song')) || (id === 'olya' && !lulled(h)); }
const lulled = (h: House): boolean => { const s = h.at.olya; return !s || (wishOk(h, 'olya', 'warm', spotOf(s)) && wishOk(h, 'olya', 'lull', spotOf(s))); };

export function wishOk(h: House, id: Id, w: Wish, s: Spot): boolean {
  const m = mates(h, s.room, id);
  switch (w) {
    case 'warm': return feels(h, id, s) >= 2;
    case 'cool': return feels(h, id, s) <= 1;
    case 'lie': return s.kind === 'lie';
    case 'low': return s.room === 'hall' || s.room === 'cellar';
    case 'high': return s.room === 'attic';
    case 'chair': return s.id === 'chair';
    case 'company': return m.length > 0;
    case 'story': return m.includes('granny') || m.includes('makar');
    case 'lull': return m.includes('granny') || (m.includes('gosha') && h.ate.has('song')) || h.cat === s.room || (s.room === 'attic' && h.up.includes('sky'));
    case 'quiet': return !m.some((q) => noisy(h, q));
    default: { const o = w.slice(4) as Id; return h.peace || !m.includes(o); }
  }
}
export const unmet = (h: House, id: Id): Wish[] => { const s = h.at[id]; return s ? guest(id).wish.filter((w) => !wishOk(h, id, w, spotOf(s))) : guest(id).wish; };
/** the same house if `id` sat on `spot` (whoever is there takes his old place) */
export function moved(h: House, id: Id, spot: string): House { const at = { ...h.at }, o = (Object.keys(at) as Id[]).find((q) => at[q] === spot && q !== id), old = at[id]; at[id] = spot; if (o) { if (old) at[o] = old; else delete at[o]; } return { ...h, at }; }

/** Is there a way to make all of them content with at most `extra` blankets and bowls? Returns it. Local search with restarts, deterministic for a seed. */
export function solve(who: Id[], up: readonly Up[], extra = 3, seed = 1, tries = 60): House | null {
  let r = seed; const rnd = () => { r = (r * 16807 + 11) % 2147483647; return r / 2147483647; }, S = spots(up).map((s) => s.id); if (who.length > S.length) return null;
  const cost = (h: House): number => { let cold = 0, bad = 0; for (const id of who) for (const w of unmet(h, id)) { if (w === 'warm' && feels(h, id, spotOf(h.at[id]!)) === 1) cold++; else bad++; } return bad * 10 + Math.max(0, cold - extra) * 10 + cold * 0.1; };
  for (let t = 0; t < tries; t++) {
    const h = newHouse(up); h.logs = t % 3 === 2 ? 3 : 2; if (who.includes('gosha') && who.includes('goat')) h.ate.add('song'); h.cat = (['up', 'hall', 'attic'] as const)[t % 3]; const f = [...S].sort(() => rnd() - 0.5); who.forEach((id, i) => { h.at[id] = f[i]; });
    let cur: House = h, c = cost(h); for (let i = 0; i < 260 && c >= 10; i++) { const n = moved(cur, who[Math.floor(rnd() * who.length)], S[Math.floor(rnd() * S.length)]), k = cost(n); if (k <= c || rnd() < 0.04) { cur = n; c = k; } }
    if (c < 10) return cur;
  }
  return null;
}

/** A night after the told ones: a cast that surely fits. Those not met for long come first; `inv` was called by telephone. */
export function anyNight(met: Record<string, number>, up: readonly Up[], inv: Id | null, rnd: () => number): NightDef {
  for (let t = 0; t < 30; t++) {
    const pool = GUESTS.map((q) => q.id).filter((q) => q !== inv && q !== 'moroz' && (q !== 'makar' || rnd() < 0.3)).map((q) => ({ q, k: (met[q] ?? 0) * 0.35 + rnd() * 1.6 })).sort((a, b) => a.k - b.k).map((o) => o.q);
    const n = Math.min(8, 6 + Math.floor(rnd() * 2) + (up.includes('bunk') ? 1 : 0)), c = [...(inv ? [inv] : []), ...pool].slice(0, n); if (rnd() < 0.18 && !inv) c[n - 1] = 'moroz'; if (!solve(c, up, 3, 1 + Math.floor(rnd() * 1e6), 9)) continue;
    const last = c.includes('moroz') && c[0] !== 'moroz' ? c.splice(c.indexOf('moroz'), 1) : c.splice(c.length - 1, 1), low = c.splice(-2), steps: Step[] = [{ k: 'come', who: [c[0]] }];
    for (let i = 1; i < c.length;) { const two = c.length - i > 1 && rnd() < 0.4 ? 2 : 1; steps.push({ k: 'come', who: c.slice(i, i + two) }); i += two; }
    steps.splice(2, 0, { k: 'wind' }); steps.push({ k: 'lost', who: low }, { k: 'door' }, { k: 'come', who: last }); return { id: 'any', steps };
  }
  return { ...NIGHTS[1 + Math.floor(rnd() * 3)], id: 'any' };
}
export const provable = (n: NightDef, up: readonly Up[]): boolean => !!solve(everyone(n), up);
