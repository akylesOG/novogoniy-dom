export interface ChoreResult {
  /** 0..1 — how neatly it was done (chore-defined). */
  quality: number;
  /** Seconds spent in the chore. */
  seconds: number;
}

export type StarCount = 1 | 2 | 3;

/**
 * Default star rule. Cozy: finishing always gives at least 1 star.
 * 2 stars for good quality OR a quick finish, 3 stars for both.
 */
export function defaultStars(r: ChoreResult, parSeconds: number, goodQuality = 0.7): StarCount {
  const good = r.quality >= goodQuality;
  const quick = r.seconds <= parSeconds;
  if (good && quick) return 3;
  if (good || quick) return 2;
  return 1;
}

export function clampStars(n: number): StarCount {
  return (n >= 3 ? 3 : n <= 1 ? 1 : 2) as StarCount;
}
