import { dayKey } from './clock';

export type Lang = 'ru' | 'en';
export type KidBody = 'boy' | 'girl';
export type OutfitSlot = 'hat' | 'scarf' | 'mittens' | 'coat' | 'boots';

export interface PathPoint { x: number; y: number }

export interface ChoreRecord {
  bestStars: number;
  /** YYYY-MM-DD of the last completion. Daily chores count as "done" only when this equals today. */
  doneOnDay?: string;
  timesDone: number;
  /** Best star rating reached on `doneOnDay` (stars are paid once per day: replays only pay an improvement). */
  dayStars?: number;
  /** Free-form per-chore state (e.g. how the result looks in the hub). Owned by that chore. */
  state?: unknown;
}

/** The in-game radio (src/radio). Songs themselves live in IndexedDB on the phone, never in the save. */
export interface RadioSettings {
  /** The player wants the radio playing (resumed on the first tap after launch). */
  on: boolean;
  shuffle: boolean;
  /** Id of the current song (IndexedDB key), null = first in the playlist. */
  current: string | null;
  /** 0..1, separate from SFX (ignored on iPhone, where only the side buttons change media volume). */
  volume: number;
}

export interface SaveV1 {
  version: 1;
  lang: Lang;
  /** null until the player picks a kid on the start screen. */
  kid: { body: KidBody; outfit: Partial<Record<OutfitSlot, string>> } | null;
  stars: number;
  owned: string[];
  chores: Record<string, ChoreRecord>;
  tree: {
    ornaments: { itemId: string; x: number; y: number }[];
    tinsel: PathPoint[][];
    garland: PathPoint[][];
    topper: string | null;
    lightsOn: boolean;
  };
  /** Ids of house/yard decor the player has placed (bought items). */
  decor: string[];
  settings: { music: boolean; sfx: boolean };
  radio: RadioSettings;
  lastPlayedDay?: string;
}

export type Save = SaveV1;

export function defaultSave(): Save {
  return {
    version: 1,
    lang: 'ru',
    kid: null,
    stars: 0,
    owned: [],
    chores: {},
    tree: { ornaments: [], tinsel: [], garland: [], topper: null, lightsOn: false },
    decor: [],
    settings: { music: true, sfx: true },
    radio: { on: false, shuffle: false, current: null, volume: 0.8 },
  };
}

/** Upgrade any older/partial save to the current shape. Unknown fields are kept. */
export function migrate(raw: unknown): Save {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<Save> & { version?: number };
  // (future: if r.version === 1 → 2 ...)
  // A hand-edited / truncated / foreign save must never crash a scene: every field is type-checked, bad ones → default.
  const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
  const arr = <T>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? v as T[] : fallback);
  const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
  const rt = obj(r.tree), rs = obj(r.settings), rr = obj(r.radio);
  const isPt = (p: unknown): p is PathPoint => !!p && Number.isFinite((p as PathPoint).x) && Number.isFinite((p as PathPoint).y);
  const paths = (v: unknown): PathPoint[][] => arr<unknown>(v, []).filter(Array.isArray).map((l) => (l as unknown[]).filter(isPt)).filter((l) => l.length >= 2);
  const strs = (v: unknown) => arr<unknown>(v, []).filter((x): x is string => typeof x === 'string');
  const chores: Record<string, ChoreRecord> = {};
  for (const [id, c] of Object.entries(obj(r.chores))) {
    const o = obj(c);
    if (!Object.keys(o).length) continue;
    chores[id] = {
      ...o,
      bestStars: Number.isFinite(o.bestStars) ? o.bestStars as number : 0,
      timesDone: Number.isFinite(o.timesDone) ? o.timesDone as number : 0,
      doneOnDay: typeof o.doneOnDay === 'string' ? o.doneOnDay : undefined,
    } as ChoreRecord;
  }
  const kid = obj(r.kid);
  return {
    ...d,
    ...r,
    version: 1,
    lang: r.lang === 'en' || r.lang === 'ru' ? r.lang : d.lang,
    kid: kid.body === 'boy' || kid.body === 'girl' ? { body: kid.body, outfit: obj(kid.outfit) as Partial<Record<OutfitSlot, string>> } : null,
    stars: Number.isFinite(r.stars) ? Math.max(0, Math.floor(r.stars as number)) : 0,
    tree: {
      ...d.tree,
      ...rt,
      ornaments: arr<Save['tree']['ornaments'][number]>(rt.ornaments, [])
        .filter((o) => o && typeof o.itemId === 'string' && isPt(o)),
      tinsel: paths(rt.tinsel),
      garland: paths(rt.garland),
      topper: typeof rt.topper === 'string' ? rt.topper : null,
      lightsOn: bool(rt.lightsOn, false),
    },
    settings: { ...d.settings, ...rs, music: bool(rs.music, true), sfx: bool(rs.sfx, true) },
    radio: {
      on: bool(rr.on, false),
      shuffle: bool(rr.shuffle, false),
      current: typeof rr.current === 'string' ? rr.current : null,
      volume: Number.isFinite(rr.volume) ? Math.min(1, Math.max(0, rr.volume as number)) : d.radio.volume,
    },
    chores,
    owned: strs(r.owned),
    decor: strs(r.decor),
  };
}

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

const KEY = 'cozy-ny.save';

function memoryKV(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

function safeLocalStorage(): KV {
  try {
    const ls = globalThis.localStorage;
    const probe = '__probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryKV();
  }
}

type Listener = (s: Save) => void;

/** The save store. One instance (`store`) is shared by the whole game. */
export class SaveStore {
  private data: Save;
  private listeners = new Set<Listener>();
  constructor(private kv: KV = safeLocalStorage()) {
    this.data = this.read();
  }

  private read(): Save {
    try {
      const txt = this.kv.getItem(KEY);
      return txt ? migrate(JSON.parse(txt)) : defaultSave();
    } catch {
      return defaultSave();
    }
  }

  get(): Readonly<Save> {
    return this.data;
  }

  /** Mutate the save and persist immediately. */
  update(fn: (s: Save) => void): void {
    fn(this.data);
    this.persist();
  }

  persist(): void {
    try {
      this.kv.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* storage full / private mode: keep playing in memory */
    }
    this.listeners.forEach((l) => l(this.data));
  }

  onChange(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  reset(): void {
    this.data = defaultSave();
    this.persist();
  }

  // ---- chores ----
  chore(id: string): ChoreRecord {
    return this.data.chores[id] ?? { bestStars: 0, timesDone: 0 };
  }

  /** True if a daily chore was completed today. */
  isDoneToday(id: string, today = dayKey()): boolean {
    return this.data.chores[id]?.doneOnDay === today;
  }

  /**
   * Record a completion; best is kept. Stars are paid once per chore per day: a replay on the same day only pays
   * the improvement over that day's best rating (no farming by re-entering). Returns stars awarded (may be 0).
   */
  completeChore(id: string, stars: number, state?: unknown, today = dayKey()): number {
    let awarded = stars;
    this.update((s) => {
      const prev = s.chores[id] ?? { bestStars: 0, timesDone: 0 };
      const paidToday = prev.doneOnDay === today ? (prev.dayStars ?? prev.bestStars) : 0;
      awarded = Math.max(0, stars - paidToday);
      s.chores[id] = {
        ...prev,
        bestStars: Math.max(prev.bestStars, stars),
        doneOnDay: today,
        dayStars: Math.max(paidToday, stars),
        timesDone: prev.timesDone + 1,
        state: state === undefined ? prev.state : state,
      };
      s.stars += awarded;
    });
    return awarded;
  }

  setChoreState(id: string, state: unknown): void {
    this.update((s) => {
      const prev = s.chores[id] ?? { bestStars: 0, timesDone: 0 };
      s.chores[id] = { ...prev, state };
    });
  }

  // ---- economy ----
  owns(itemId: string): boolean {
    return this.data.owned.includes(itemId);
  }

  /** Spend stars on an item. Returns false if too poor or already owned. */
  buy(itemId: string, price: number): boolean {
    if (this.owns(itemId) || this.data.stars < price) return false;
    this.update((s) => {
      s.stars -= price;
      s.owned.push(itemId);
    });
    return true;
  }

  // ---- export / import (backup against Safari storage eviction) ----
  exportCode(): string {
    const bytes = new TextEncoder().encode(JSON.stringify(this.data));
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin);
  }

  importCode(code: string): boolean {
    try {
      const bin = atob(code.trim());
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (!parsed || typeof parsed !== 'object' || (parsed as { version?: unknown }).version === undefined) return false;
      this.data = migrate(parsed);
      this.persist();
      return true;
    } catch {
      return false;
    }
  }
}

export const store = new SaveStore();
