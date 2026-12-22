/**
 * SNOWBALL modes: Levels + Endless. Pure data and math, no Phaser.
 *
 * Stars still come only from ChoreScene.complete() (paid once per day, a replay only pays the improvement).
 * A mode session reports ONE quality value when you leave: the best of the levels cleared / runs played this visit.
 *   level:   0 flakes → 0 (no payout); 1/2/3 flakes → 0.45 / 0.62 / 0.8 (levels 1–2 cap at ★★)
 *   endless: score / SCORE_FULL[diff]
 * and «Легко» caps at ★★ in both, so the easy path can't out-earn the normal round.
 */
import { clamp } from './geom';

export type Mode = 'normal' | 'levels' | 'endless';
export type Diff = 'easy' | 'normal' | 'hard';
export const DIFFS: Diff[] = ['easy', 'normal', 'hard'];

/** Target speed, pop-up window (stay × and hitbox pad), wind strength. */
export const DIFF: Record<Diff, { stay: number; speed: number; wind: number; pad: number; time: number; cap: number; streak: number }> = {
  easy: { stay: 1.35, speed: 0.75, wind: 0.5, pad: 12, time: 1.2, cap: 0.7, streak: 4 },
  normal: { stay: 1, speed: 1, wind: 1, pad: 4, time: 1, cap: 1, streak: 3 },
  hard: { stay: 0.72, speed: 1.3, wind: 1.5, pad: 0, time: 0.9, cap: 1, streak: 3 },
};

/** Things the director can pop up (cans & icicles are static props). */
export type Spawn = 'kid' | 'crow' | 'snowman' | 'sled' | 'fastcrow';
/** What a hit counts as. */
export type Tag = 'kid' | 'crow' | 'fastcrow' | 'can' | 'icicle' | 'snowman' | 'sled' | 'power';

export interface PlayCfg {
  spawn: Spawn[];
  cans: number;        // cans kept on the posts
  icicles: boolean;
  friend: number;      // chance that a kid pop-up is the little sister (don't hit her!)
  wind: number;        // 0..1 of WIND_MAX
  gust?: boolean;      // wind breathes in and out
  budget: number;      // pop-ups at once
  stay: number;        // base pop-up window (ms)
  gap: number;         // ms between spawns
  sled?: number;       // sled speed factor
}

export interface LevelDef extends PlayCfg {
  key: string;         // i18n: lv.<key>
  goal: 'hits' | 'combo';
  need: number;
  count?: Tag[];       // which hits count (default: any)
  time: number;        // seconds (0 = no clock)
  balls: number;       // 0 = unlimited
}

export const WIND_MAX = 150;   // px of sideways drift at full pull
export const SLED_SPEED = 150; // px/s

const L = (o: Partial<LevelDef> & Pick<LevelDef, 'key' | 'goal' | 'need'>): LevelDef => ({
  spawn: [], cans: 2, icicles: false, friend: 0, wind: 0, budget: 1, stay: 3400, gap: 1200, time: 45, balls: 0, ...o,
});

/** 15 handcrafted levels, gentle → spicy. */
export const LEVELS: LevelDef[] = [
  L({ key: 'warm', goal: 'hits', need: 4, count: ['can'], cans: 3, budget: 0 }),
  L({ key: 'kids', goal: 'hits', need: 5, count: ['kid'], spawn: ['kid'], stay: 3600, gap: 1300 }),
  L({ key: 'icicles', goal: 'hits', need: 5, count: ['icicle'], cans: 0, icicles: true, budget: 0, time: 0, balls: 9 }),
  L({ key: 'crows', goal: 'hits', need: 4, count: ['crow'], spawn: ['crow', 'kid'], budget: 2, stay: 3200, time: 50 }),
  L({ key: 'sister', goal: 'hits', need: 6, count: ['kid'], spawn: ['kid'], friend: 0.3, cans: 1, budget: 2, stay: 3000, gap: 1100 }),
  L({ key: 'snowman', goal: 'hits', need: 8, spawn: ['kid', 'snowman', 'crow'], budget: 2, stay: 2800, gap: 1000 }),
  L({ key: 'sled', goal: 'hits', need: 4, count: ['sled'], spawn: ['sled', 'kid'], budget: 2, time: 50 }),
  L({ key: 'breeze', goal: 'hits', need: 7, spawn: ['kid', 'crow'], cans: 3, wind: 0.6, budget: 2, stay: 3000 }),
  L({ key: 'combo', goal: 'combo', need: 4, spawn: ['kid', 'crow'], cans: 3, budget: 2, stay: 3000, time: 0, balls: 20 }),
  L({ key: 'bully', goal: 'hits', need: 3, count: ['fastcrow'], spawn: ['fastcrow', 'kid'], cans: 1, budget: 2, time: 50 }),
  L({ key: 'blizzard', goal: 'hits', need: 10, spawn: ['kid', 'crow', 'snowman'], wind: 0.9, gust: true, budget: 3, stay: 2600, gap: 900 }),
  L({ key: 'friends', goal: 'hits', need: 9, spawn: ['kid', 'crow'], friend: 0.45, budget: 3, stay: 2400, gap: 850, time: 40 }),
  L({ key: 'sledwind', goal: 'hits', need: 5, count: ['sled'], spawn: ['sled', 'fastcrow'], wind: 0.7, budget: 2, time: 50, sled: 1.2 }),
  L({ key: 'combostorm', goal: 'combo', need: 5, spawn: ['kid', 'crow', 'snowman', 'sled'], friend: 0.2, wind: 0.6, gust: true, budget: 3, stay: 2600, time: 0, balls: 25 }),
  L({ key: 'boss', goal: 'hits', need: 15, spawn: ['kid', 'crow', 'snowman', 'sled', 'fastcrow'], friend: 0.3, wind: 0.8, gust: true, icicles: true, budget: 4, stay: 2300, gap: 750, time: 55, sled: 1.3 }),
];

/** Endless: wave n mixes in the level mechanics one by one and keeps speeding up. */
export function waveCfg(n: number): PlayCfg {
  const f = Math.min(1 + (n - 1) * 0.1, 2.2);
  const spawn: Spawn[] = ['kid'];
  if (n >= 2) spawn.push('crow');
  if (n >= 3) spawn.push('snowman');
  if (n >= 5) spawn.push('sled');
  if (n >= 7) spawn.push('fastcrow');
  return {
    spawn, cans: n < 3 ? 2 : 3, icicles: n >= 2,
    friend: n >= 4 ? Math.min(0.15 + (n - 4) * 0.03, 0.35) : 0,
    wind: n >= 6 ? Math.min(0.3 + (n - 6) * 0.12, 1) : 0, gust: n >= 9,
    budget: Math.min(1 + Math.floor(n / 2), 4), stay: 3600 / f, gap: 1400 / f, sled: Math.min(0.8 + n * 0.05, 1.6),
  };
}
export const waveNeed = (n: number) => 5 + n;

export const POINTS: Record<Tag, number> = { kid: 10, can: 10, icicle: 10, crow: 15, snowman: 15, sled: 20, fastcrow: 30, power: 5 };
/** Combo multiplier ×1..×5: +1 every 3 hits in a row. */
export const multOf = (combo: number) => Math.min(5, 1 + Math.floor(combo / 3));

export type Power = 'giant' | 'triple' | 'slow' | 'tea';
export const POWERS: Power[] = ['giant', 'triple', 'slow', 'tea'];

/** 1 flake: goal met · 2: accuracy ≥ 50 % · 3: accuracy ≥ 70 %. */
export function flakesOf(won: boolean, hits: number, throws: number): number {
  if (!won) return 0;
  const acc = throws > 0 ? hits / throws : 0;
  return 1 + (acc >= 0.5 ? 1 : 0) + (acc >= 0.7 ? 1 : 0);
}

export function levelQuality(idx: number, flakes: number, diff: Diff): number {
  if (flakes <= 0) return 0;
  return Math.min([0, 0.45, 0.62, 0.8][Math.min(flakes, 3)], idx < 2 ? 0.62 : 1, DIFF[diff].cap);
}

export const SCORE_FULL: Record<Diff, number> = { easy: 1500, normal: 1200, hard: 900 };
export const endlessQuality = (score: number, diff: Diff) => Math.min(clamp(score / SCORE_FULL[diff], 0, 1), DIFF[diff].cap);

// ─────────────────────────────── saved progress (inside save.chores.snowball.state.sb) ───────────────────────────────

export interface Progress { lv: Record<Diff, number[]>; best: Record<Diff, number>; diff: Diff }

export function readProgress(state: unknown): Progress {
  const sb = (state as { sb?: Partial<Progress> } | null | undefined)?.sb;
  const lv = (d: Diff) => LEVELS.map((_, i) => Number(sb?.lv?.[d]?.[i] ?? 0) || 0);
  return {
    lv: { easy: lv('easy'), normal: lv('normal'), hard: lv('hard') },
    best: { easy: Number(sb?.best?.easy ?? 0) || 0, normal: Number(sb?.best?.normal ?? 0) || 0, hard: Number(sb?.best?.hard ?? 0) || 0 },
    diff: sb?.diff && DIFFS.includes(sb.diff) ? sb.diff : 'normal',
  };
}

/** Level i is open once level i−1 was cleared on any difficulty. */
export const unlocked = (p: Progress, i: number) => i === 0 || DIFFS.some((d) => p.lv[d][i - 1] > 0);
export const totalFlakes = (p: Progress, d: Diff) => p.lv[d].reduce((a, b) => a + b, 0);
