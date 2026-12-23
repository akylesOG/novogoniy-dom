import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import type { Juice } from '../../core/juice';
import type { uiRows } from '../../core/layout';
import { store } from '../../core/save';
import { fadeTo } from '../../core/ui';
import { rng } from '../../forest';
import { preloadKid } from '../../kid';
import { Talk } from './art';
import './sfx';
import { buildGlade } from './glade';
import { buildHaul } from './haul';
import { buildSaw } from './saw';
import { buildYard } from './yard';
import { NAMES, WISHES, judge, makeGrove, type Match, type TreeSpec, type Wish } from './trees';

export type Stage = 'glade' | 'saw' | 'haul' | 'yard';
export type Zone = 'drift' | 'young' | 'stump' | 'lunch' | 'snowman';
export interface AlbumTree extends TreeSpec { lost: number; stars: number; wish: string; ok: number }
export interface Album { v: 1; trees: AlbumTree[]; seen: Record<string, number>; best: { tall?: number; combo?: number; whole?: number; cones?: number }; finds: Record<string, number>; way?: string }
export interface Run {
  r: () => number; level: number; wish: Wish; grove: TreeSpec[]; tree: TreeSpec; match: Match; oops: number;
  /** strokes in rhythm / all, longest streak */
  good: number; strokes: number; combo: number;
  fall: -1 | 1; zones: { l: Zone; r: Zone }; hit: Zone; lean: -1 | 0 | 1;
  /** boughs kept 0..1 */
  cond: number; pie: number; cones: number; coneMax: number; way: 'steep' | 'long'; hare: boolean; find: string; secs: number; quality: number;
}
export const FINDS = ['knife', 'coin', 'arrow', 'heart'] as const;

/**
 * THE FORESTER'S TREE. Four stages, each a clean restart of this scene (so only one set of baked textures is alive):
 *   glade.ts  read the wish, walk, shake the snow off, compare with the pole, spot who lives inside, pick
 *   saw.ts    pick the fall side, chop a notch, saw in turns with grandpa (every stroke in rhythm plays the next note of the tune), rock it over, the fall, rope
 *   haul.ts   one thumb: hold = go, let go = brake; steep or long way
 *   yard.ts   the tree stands, the verdict, lanterns, the album
 * URL: ftSeed=7 (deterministic) · ftFast=1 (few strokes, short road) · ftStage=saw|haul|yard · ftWish=mum… · ftLevel=0..6 · ftWay=steep|long · ftRare=1 (all rare moments)
 * Test hook: window.__foresttree = { stage, state, ... } — see each stage.
 */
export default class ForestTreeScene extends ChoreScene {
  run!: Run; private next?: Stage; talk!: Talk; fast = false; rare = false; q!: URLSearchParams;
  constructor() { super('foresttree'); }
  preload(): void { preloadKid(this); }

  // the stages live in their own files; they reach the base through these
  tr = (k: string, v?: Record<string, string | number>): string => this.tt(k, v);
  hint(k: string, v?: Record<string, string | number>): void { this.setHint(k ? this.tt(k, v) : ''); }
  snd(n: string, volume = 1, pitch = 1, pan = 0): void { this.sfx(n, { volume, pitch, pan }); }
  get ui(): ReturnType<typeof uiRows> { return this.rows; }
  get fx(): Juice { return this.juice; }
  finish(state: Album): void { this.complete({ quality: this.run.quality, seconds: this.run.secs + this.elapsed() }, state); }
  go(stage: Stage): void { if (this.next) return; this.run.secs += this.elapsed(); this.next = stage; fadeTo(this, this.scene.key); }
  expose(o: object): void { const d = Object.getOwnPropertyDescriptors(o); (window as unknown as { __foresttree: object }).__foresttree = Object.defineProperties({}, d); }
  /** frame callback with a clamped dt in seconds */
  tick(fn: (dt: number) => void): void { const f = (_: number, dt: number) => fn(Math.min(dt, 50) / 1000); this.events.on('update', f); this.events.once('shutdown', () => this.events.off('update', f)); }

  album(): Album { const s = store.chore('foresttree').state as Partial<Album> | undefined; return { v: 1, trees: [...(s?.trees ?? [])], seen: { ...(s?.seen ?? {}) }, best: { ...(s?.best ?? {}) }, finds: { ...(s?.finds ?? {}) } }; }

  private newRun(): Run {
    const q = this.q, seed = Number(q.get('ftSeed')) || Math.floor(Math.random() * 1e9), r = rng(seed), level = Math.min(6, Number(q.get('ftLevel') ?? store.chore('foresttree').timesDone)), seen = this.album().seen;
    const pool = level === 0 ? WISHES.slice(0, 1) : WISHES.filter((w) => !w.rare), last = this.album().trees[0]?.wish;
    let wish = pool.filter((w) => w.id !== last)[Math.floor(r() * pool.filter((w) => w.id !== last).length)] ?? WISHES[0];
    if (level > 0 && r() < 0.14 && last !== 'lonely') wish = WISHES[5];
    wish = WISHES.find((w) => w.id === q.get('ftWish')) ?? wish;
    const grove = makeGrove(r, wish, level === 0 ? 4 : level < 3 ? 5 : 6, level, [...Array(NAMES).keys()].filter((i) => !seen[i])), tree = grove.find((t) => judge(t, wish).n === 3 && !t.guest) ?? grove[0];
    const soft: Zone[] = level === 0 ? ['drift'] : ['drift', 'drift', 'lunch'], hard: Zone[] = level === 0 ? ['young'] : ['young', 'stump', 'snowman', 'young'], a = soft[Math.floor(r() * soft.length)], b = hard[Math.floor(r() * hard.length)], flip = r() < 0.5;
    return {
      r, level, wish, grove, tree, match: judge(tree, wish), oops: 0, good: 0, strokes: 0, combo: 0, fall: 1, zones: flip ? { l: a, r: b } : { l: b, r: a }, hit: a, lean: level === 0 ? 0 : r() < 0.55 ? (flip ? 1 : -1) : 0,
      cond: 1, pie: 1, cones: 0, coneMax: 0, way: q.get('ftWay') === 'long' ? 'long' : 'steep', hare: false, find: this.rare || r() < 0.16 ? FINDS[Math.floor(r() * FINDS.length)] : '', secs: 0, quality: 0,
    };
  }

  protected build(): void {
    this.q = new URLSearchParams(location.search); this.fast = this.q.get('ftFast') === '1'; this.rare = this.q.get('ftRare') === '1';
    let stage = this.next; this.next = undefined;
    if (!stage || !this.run) { this.run = this.newRun(); stage = (this.q.get('ftStage') as Stage) || 'glade'; }
    this.talk = new Talk(this);
    if (stage === 'saw') audio.stopMusic(); else audio.playMusic('hub');
    ({ glade: buildGlade, saw: buildSaw, haul: buildHaul, yard: buildYard })[stage](this);
    // the base puts the hint and the ← pill into the world; the glade and the road scroll, so pin them
    this.events.once('update', () => this.children.list.forEach((o) => { const q = o as unknown as { depth: number; setScrollFactor?: (v: number) => void }; if (q.depth >= 2000) q.setScrollFactor?.(0); }));
  }
}
