import { FOLK, type PersonLook } from '../../fair';
import type { Drum, Mood } from './music';
import type { Stop, Stops } from './voice';

/** WHO COMES AND WHAT THEY LIKE (pure). Tempo in beats per minute. Three stories each, one for every evening they left happy. */
export type Joy = 'dance' | 'waltz' | 'tear' | 'hum' | 'hop';
export interface Guest { id: string; looks: PersonLook[]; lo: number; hi: number; like: Stop[]; hate: Stop[]; mood: Mood[]; joy: Joy; coins: number; /** voice */ pitch: number }
const F = FOLK;
export const GUESTS: Guest[] = [
  { id: 'old', looks: [{ ...F.coachman, coat: 0x4a4a6a, beard: 0xf0ece8, glasses: true, seed: 21 }, { ...F.granny, coat: 0x8a5a78, hatCol: 0xe8dcc8, hold: 'none', size: 0.92, seed: 22 }], lo: 58, hi: 104, like: ['flute'], hate: ['drum', 'piccolo'], mood: ['tender', 'sad'], joy: 'waltz', coins: 4, pitch: 0.8 },
  { id: 'kids', looks: [{ ...F.boy, seed: 23 }, { ...F.girl, coat: 0xd8526a, hatCol: 0x2f8a9a, hold: 'none', seed: 24 }], lo: 128, hi: 230, like: ['drum'], hate: [], mood: ['merry'], joy: 'hop', coins: 2, pitch: 1.5 },
  { id: 'lady', looks: [{ ...F.lady, hold: 'none', seed: 25 }], lo: 62, hi: 108, like: ['viola'], hate: ['drum'], mood: ['sad', 'magic'], joy: 'tear', coins: 4, pitch: 1.15 },
  { id: 'cab', looks: [{ ...F.coachman, coat: 0x2a5a48, beard: 0xa8683a, seed: 26 }], lo: 108, hi: 185, like: ['bass', 'drum'], hate: [], mood: ['merry'], joy: 'dance', coins: 3, pitch: 0.65 },
  { id: 'merchant', looks: [{ ...F.merchant, hold: 'parcel', seed: 27 }], lo: 78, hi: 128, like: ['bass', 'viola'], hate: ['piccolo'], mood: ['tender', 'merry'], joy: 'hum', coins: 6, pitch: 0.7 },
  { id: 'lantern', looks: [{ ...F.girl, coat: 0x5a6ac0, hatCol: 0xf4e8e0, seed: 28 }], lo: 84, hi: 150, like: ['flute'], hate: ['viola'], mood: ['magic', 'tender'], joy: 'hum', coins: 2, pitch: 1.6 },
  { id: 'baker', looks: [{ ...F.baker, seed: 29 }], lo: 96, hi: 160, like: ['flute', 'bass'], hate: [], mood: ['merry', 'tender'], joy: 'dance', coins: 3, pitch: 1.05 },
  { id: 'pair', looks: [{ coat: 0x3a4a80, hat: 'ushanka', hatCol: 0x4a3a34, trim: 0xe8d8c0, seed: 30 }, { coat: 0xb84a5a, hat: 'kokoshnik', hatCol: 0xf0c050, skirt: true, trim: 0xffffff, size: 0.95, seed: 31 }], lo: 80, hi: 142, like: ['flute', 'viola'], hate: ['drum'], mood: ['tender', 'sad', 'magic'], joy: 'waltz', coins: 4, pitch: 1.1 },
  { id: 'glass', looks: [{ ...F.glassblower, hold: 'none', seed: 32 }], lo: 70, hi: 130, like: ['bass'], hate: ['piccolo'], mood: ['magic', 'sad'], joy: 'hum', coins: 3, pitch: 0.7 },
  { id: 'jester', looks: [{ coat: 0xd8842e, hat: 'jester', hatCol: 0xc8322e, trim: 0xffe9a6, seed: 33 }], lo: 140, hi: 260, like: ['drum', 'bass'], hate: [], mood: ['merry', 'magic'], joy: 'dance', coins: 3, pitch: 1.3 },
];
export const ASKER: PersonLook = { ...F.granny, coat: 0x4a5a8a, hatCol: 0xd8433a, glasses: true, hold: 'none', size: 0.94, seed: 40 };
export const guest = (id: string): Guest => GUESTS.find((g) => g.id === id)!;

export type Wish = { kind: 'slow' | 'fast' | 'play' } | { kind: 'off' | 'on'; stop: Stop } | { kind: 'mood'; mood: Mood } | null;
export interface Fit { fit: number; wish: Wish }
/** how well this music suits this person, and what would help most */
/** `have`: moods of the drums the player owns; nobody asks for a tune that cannot be played yet */
export function suits(g: Guest, bpm: number, stops: Stops, d: Drum, have?: readonly Mood[]): Fit {
  const off = bpm < g.lo ? g.lo - bpm : bpm > g.hi ? bpm - g.hi : 0, tempo = Math.max(0, 1 - off / 38), likes = g.like.filter((s) => stops[s]).length / g.like.length, bad = g.hate.find((s) => stops[s]), sound = Math.max(0, 0.35 + 0.65 * likes - (bad ? 0.75 : 0)), mood = d.own ? 0.9 : g.mood.includes(d.mood) ? 1 : have && !g.mood.some((m) => have.includes(m)) ? 0.8 : 0.35, ask = have ? g.mood.find((m) => have.includes(m)) ?? g.mood[0] : g.mood[0];
  const loss: [number, Wish][] = [[(1 - tempo) * 0.42, { kind: bpm < g.lo ? 'fast' : 'slow' }], [(1 - sound) * 0.33, bad ? { kind: 'off', stop: bad } : { kind: 'on', stop: g.like.find((s) => !stops[s]) ?? g.like[0] }], [(1 - mood) * 0.25, { kind: 'mood', mood: ask }]]; loss.sort((a, b) => b[0] - a[0]);
  return { fit: 0.55 * (0.42 * tempo + 0.33 * sound + 0.25 * mood) + 0.45 * Math.min(tempo, sound, mood), wish: loss[0][0] > 0.09 ? loss[0][1] : null };
}
