/** What the forest remembers between visits. */
export const ITEMS = ['mitten', 'glasses', 'ladle', 'bell', 'key', 'boot', 'clock', 'spoon', 'button', 'ball', 'comb', 'horse', 'radio', 'cup', 'sign', 'umbrella', 'sock', 'medal', 'bulb', 'mirror', 'accordion'] as const;
/** need a trick learned later: whistle three times (never do), let the mushrooms count to seven, become his friend */
export const SECRETS = ['whistle', 'cap', 'heart'] as const;
export type ItemId = (typeof ITEMS)[number] | (typeof SECRETS)[number];
export const ALL: readonly ItemId[] = [...ITEMS, ...SECRETS];
export interface Memory { items: Partial<Record<ItemId, number>>; fr: number; whistles: number; caught: number;
  /** nights since he learnt to hide properly; how often each trick was played lately; hunts won at the first accusation */
  nights: number; habits: Record<string, number>; clean: number }
export const FR_MAX = 12;
export function readMemory(s: unknown): Memory {
  const o = (s && typeof s === 'object' ? s : {}) as Partial<Memory>, n = (v: unknown) => (Number.isFinite(v) ? Math.max(0, Number(v)) : 0), items: Memory['items'] = {};
  if (o.items && typeof o.items === 'object') for (const id of ALL) if (n((o.items as Record<string, unknown>)[id])) items[id] = n(o.items[id]);
  const habits: Memory['habits'] = {}; if (o.habits && typeof o.habits === 'object') for (const k of Object.keys(o.habits)) habits[k] = n(o.habits[k]);
  return { items, fr: Math.min(FR_MAX, n(o.fr)), whistles: n(o.whistles), caught: n(o.caught), nights: n(o.nights), habits, clean: n(o.clean) };
}
export const found = (s: unknown): number => Object.keys(readMemory(s).items).length;
/** 0 trickster · 1 curious · 2 pal · 3 friend */
export const mood = (fr: number): 0 | 1 | 2 | 3 => (fr >= 10 ? 3 : fr >= 6 ? 2 : fr >= 3 ? 1 : 0);
