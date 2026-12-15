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
  /** Free-form per-chore state (e.g. how the result looks in the hub). Owned by that chore. */
  state?: unknown;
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
  };
}

/** Upgrade any older/partial save to the current shape. Unknown fields are kept. */
export function migrate(raw: unknown): Save {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<Save> & { version?: number };
  // (future: if r.version === 1 → 2 ...)
  return {
    ...d,
    ...r,
    version: 1,
    tree: { ...d.tree, ...(r.tree ?? {}) },
    settings: { ...d.settings, ...(r.settings ?? {}) },
    chores: { ...(r.chores ?? {}) },
    owned: Array.isArray(r.owned) ? r.owned : [],
    decor: Array.isArray(r.decor) ? r.decor : [],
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

  /** Record a completion. Awards `stars` to the balance; best is kept. Returns stars awarded. */
  completeChore(id: string, stars: number, state?: unknown, today = dayKey()): number {
    this.update((s) => {
      const prev = s.chores[id] ?? { bestStars: 0, timesDone: 0 };
      s.chores[id] = {
        ...prev,
        bestStars: Math.max(prev.bestStars, stars),
        doneOnDay: today,
        timesDone: prev.timesDone + 1,
        state: state === undefined ? prev.state : state,
      };
      s.stars += stars;
    });
    return stars;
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
