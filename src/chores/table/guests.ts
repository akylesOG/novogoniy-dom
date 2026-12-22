/** Guests, their wishes and the pure rules of the festive table (no Phaser here). */
export type GuestId = 'grandpa' | 'grandma' | 'mum' | 'dad' | 'sister' | 'uncle' | 'aunt' | 'cousin' | 'neighbour' | 'brother' | 'moroz';
export type Fold = 'fan' | 'bishop' | 'roll';
export type Slot = 'plate' | 'deep' | 'side' | 'fork' | 'knife' | 'spoon' | 'dessert' | 'drink' | 'cup' | 'special';
export type Ware = 'plate' | 'plateS' | 'deep' | 'side' | 'fork' | 'chops' | 'knife' | 'spoon' | 'bigspoon' | 'dessert'
  | 'crystal' | 'juice' | 'plastic' | 'cup' | 'specs' | 'straw' | 'ice';
export type Dish = 'olivier' | 'shuba' | 'pelmeni' | 'mandarins' | 'pryaniki' | 'sandwiches' | 'bread' | 'gravy' | 'salt';
export type Wish = { ware: Ware } | { fold: Fold } | { near: Dish } | { left: true };

export const FOLDS: Fold[] = ['fan', 'bishop', 'roll'];
export const DISHES: Dish[] = ['olivier', 'shuba', 'pelmeni', 'mandarins', 'pryaniki', 'sandwiches', 'bread', 'gravy', 'salt'];
/** Dishes that are chores of their own: the real thing is served when it was cooked today. */
export const COOKED: Dish[] = ['olivier', 'shuba', 'pelmeni', 'mandarins', 'pryaniki'];
export const WEIGHT: Record<Dish, number> = { olivier: 3, shuba: 3, pelmeni: 3, mandarins: 2, pryaniki: 1, sandwiches: 2, bread: 2, gravy: 1, salt: 0.5 };
export const FISHY: Dish[] = ['shuba', 'sandwiches'];

export const SLOT_OF: Record<Ware, Slot> = {
  plate: 'plate', plateS: 'plate', deep: 'deep', side: 'side', fork: 'fork', chops: 'fork', knife: 'knife', spoon: 'spoon', bigspoon: 'spoon',
  dessert: 'dessert', crystal: 'drink', juice: 'drink', plastic: 'drink', cup: 'cup', specs: 'special', straw: 'special', ice: 'special',
};

/** Two wish sets per guest: replays alternate them (index = wish text `w.<id>.<n>`). */
const WISHES: Record<GuestId, [Wish[], Wish[]]> = {
  grandpa: [[{ ware: 'bigspoon' }, { ware: 'specs' }], [{ near: 'olivier' }]],
  grandma: [[{ fold: 'fan' }], [{ near: 'pryaniki' }]],
  mum: [[{ left: true }], [{ left: true }, { ware: 'crystal' }]],
  dad: [[{ ware: 'crystal' }], [{ fold: 'bishop' }]],
  sister: [[{ ware: 'plastic' }], [{ ware: 'plastic' }, { ware: 'straw' }]],
  uncle: [[{ near: 'pelmeni' }], [{ ware: 'bigspoon' }]],
  aunt: [[{ ware: 'plateS' }], [{ ware: 'crystal' }]],
  cousin: [[{ ware: 'straw' }], [{ fold: 'bishop' }]],
  neighbour: [[{ near: 'bread' }], [{ fold: 'roll' }]],
  brother: [[{ ware: 'chops' }], [{ near: 'mandarins' }]],
  moroz: [[{ ware: 'ice' }], [{ ware: 'ice' }, { fold: 'fan' }]],
};
const ROSTERS: GuestId[][] = [
  ['grandpa', 'mum', 'sister', 'dad', 'grandma', 'uncle'],
  ['grandma', 'aunt', 'sister', 'cousin', 'mum', 'grandpa', 'neighbour'],
  ['dad', 'brother', 'sister', 'aunt', 'grandpa', 'uncle', 'moroz', 'neighbour'],
];
const EXTRAS: Slot[][] = [['deep', 'spoon'], ['side', 'dessert'], ['cup', 'spoon'], ['side', 'cup'], ['deep', 'spoon'], ['dessert', 'cup'], ['side', 'deep', 'spoon'], ['cup', 'dessert']];

export type Chair = 'chair' | 'high' | 'arm' | 'stool';
export interface Guest { id: GuestId; alt: 0 | 1; wishes: Wish[]; need: Slot[]; tray: Ware[]; fold: Fold; chair: Chair; bladeOut: boolean }

export function seeded(seed: number): () => number {
  let s = (seed * 7919 + 17) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function shuffle<T>(a: T[], r: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Guest list for the n-th play (0 = first): 6 → 7 → 8 seats, then shuffled parties of 8 with other wishes. */
export function guestsFor(run: number): Guest[] {
  const r = seeded(run + 1);
  let ids = ROSTERS[run]?.slice();
  if (!ids) {
    const pool = shuffle((Object.keys(WISHES) as GuestId[]).filter((g) => g !== 'sister'), r).slice(0, 7);
    ids = shuffle([...pool, 'sister' as GuestId], r);
  }
  const elder = (['grandpa', 'grandma', 'neighbour', 'moroz', 'uncle'] as GuestId[]).find((e) => ids.includes(e));
  const stool = ids.filter((g) => g !== elder && g !== 'sister')[run % (ids.length - 2)];
  return ids.map((id, i) => {
    const alt = (run < 3 ? 0 : Math.floor(r() * 2)) as 0 | 1;
    const wishes = WISHES[id][alt];
    const wares = wishes.flatMap((w) => ('ware' in w ? [w.ware] : []));
    const need = new Set<Slot>(['plate', 'fork', 'knife', 'drink', ...EXTRAS[i % EXTRAS.length]]);
    if (run >= 2) need.add('side');
    for (const w of wares) if (SLOT_OF[w] !== 'special') need.add(SLOT_OF[w]);
    const tray: Ware[] = [];
    for (const s of need) {
      if (s === 'drink') {
        const want = wares.find((w) => SLOT_OF[w] === 'drink');
        const pair: Ware[] = want ? [want, want === 'crystal' ? 'juice' : 'crystal'] : i % 2 ? ['juice', 'crystal'] : ['juice', 'plastic'];
        tray.push(...pair);
      } else {
        tray.push(s as Ware);
        const want = wares.find((w) => SLOT_OF[w] === s);
        if (want) tray.push(want);
      }
    }
    for (const w of wares) if (SLOT_OF[w] === 'special') tray.push(w);
    const wantFold = wishes.find((w): w is { fold: Fold } => 'fold' in w)?.fold;
    let fold = FOLDS[(i + run) % 3];
    if (fold === wantFold) fold = FOLDS[(i + run + 1) % 3];
    return { id, alt, wishes, need: [...need], tray: shuffle(tray, r), fold, chair: id === 'sister' ? 'high' : id === elder ? 'arm' : id === stool ? 'stool' : 'chair', bladeOut: i % 2 === 1 };
  });
}

// ───────── dishes on the 2 × 5 middle of the table ─────────
export interface DishRules { spots: { x: number; y: number }[]; cat: { x: number; y: number }; near: { dish: Dish; x: number; y: number }[] }
export type Layout = Partial<Record<Dish, number>>;

/** The four spots nearest to a point are "within reach". */
export function reach(spots: { x: number; y: number }[], x: number, y: number): number[] {
  return spots.map((s, i) => [Math.hypot(s.x - x, s.y - y), i]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((q) => q[1]);
}
export function judge(l: Layout, d: DishRules): { lr: number; tb: number; balanced: boolean; catOk: boolean; near: boolean[] } {
  let lr = 0, tb = 0;
  for (const k of DISHES) {
    const s = l[k];
    if (s === undefined) continue;
    lr += WEIGHT[k] * (s % 2 ? 1 : -1);
    tb += WEIGHT[k] * (Math.floor(s / 2) - 2);
  }
  const paw = reach(d.spots, d.cat.x, d.cat.y);
  return {
    lr, tb, balanced: Math.abs(lr) <= 2.5 && Math.abs(tb) <= 5,
    catOk: FISHY.every((f) => l[f] === undefined || !paw.includes(l[f]!)),
    near: d.near.map((n) => l[n.dish] !== undefined && reach(d.spots, n.x, n.y).includes(l[n.dish]!)),
  };
}
/** Finds a layout that pleases everybody (used by the e2e script; proves the puzzle is solvable). */
export function solve(d: DishRules): Layout | null {
  const r = seeded(5), order = d.spots.map((_, i) => i);
  for (let n = 0; n < 60000; n++) {
    shuffle(order, r);
    const l: Layout = {};
    DISHES.forEach((k, i) => { l[k] = order[i]; });
    const j = judge(l, d);
    if (j.balanced && j.catOk && j.near.every(Boolean)) return l;
  }
  return null;
}
