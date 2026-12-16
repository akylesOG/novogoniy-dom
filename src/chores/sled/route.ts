/**
 * Sledding route + physics. Pure TypeScript (no Phaser, no imports) so it runs the same in the scene,
 * in the star-placement "bot" below and in plain node (`node src/chores/sled/route.ts` strips types).
 *
 * World coords: x to the right, y DOWN (like the screen). The hill descends to the right.
 * `y(x)` is the snow surface; the sled's contact point (runners) rides on it.
 */

// ───────────── tuning ─────────────
export const PHYS = {
  G: 980,            // gravity, units/s²
  MU: 0.03,          // rolling friction (× G·cosθ)
  CD: 6.9e-4,        // air drag on the ground (× v²) → terminal ≈ 560 on the mean grade
  CD_AIR: 2.4e-4,    // a little less drag in the air
  VMIN: 170,         // the sled never stalls on the slope
  VMIN_BRAKE: 125,   // gentle floor while braking
  VMAX: 780,
  BRAKE: 430,        // extra deceleration while holding on the ground
  HOP: 430,          // hop impulse along the ground normal → ~100 units high, ~0.9 s
  KICK_HOP: 1.25,    // hop boost when tapping on a kicker ramp near the lip
  GLIDE_K: 0.55,     // gravity factor while holding in the air (tuck & glide)
  GLIDE_MAX: 1.4,    // s of glide per jump
  COYOTE: 0.12,      // s after leaving the ground in which a tap still hops
  DT: 1 / 120,       // fixed physics step
  /** contact point → rider centre (for star pickup) */
  CENTER: 44,
  PICK_R: 58,
} as const;

const RAMP = 190, KICK_H = 52, KICK_DROP = 300;

export interface Kicker { lip: number; start: number; end: number }
export type StarKind = 'trail' | 'hop' | 'kicker';
export interface StarSpot { x: number; y: number; kind: StarKind }

export interface Route {
  seed: number;
  /** x where the slope ends and the flat run-out by the pond starts */
  len: number;
  /** where the sled comes to rest */
  stopX: number;
  pondA: number;
  pondB: number;
  /** total drawable extent */
  minX: number;
  maxX: number;
  kickers: Kicker[];
  hopSpots: number[];
  stars: StarSpot[];
  /** bot ride time (s) — rough length of a ride with no braking */
  botSeconds: number;
  y(x: number): number;
  /** dy/dx (positive = downhill to the right) */
  slope(x: number): number;
}

// ───────────── helpers ─────────────
export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const TAU = Math.PI * 2;

// ───────────── route ─────────────
export interface RouteOpts { fast?: boolean }

export function makeRoute(seedKey: string, opts: RouteOpts = {}): Route {
  const seed = hashStr(seedKey);
  const r = mulberry(seed);
  const len = opts.fast ? 6400 : 24000;
  const stopX = len + 720;
  const pondA = stopX + 250, pondB = stopX + 640;
  const minX = -900, maxX = pondB + 1400;
  const STEP = 2;
  const n = Math.ceil((maxX - minX) / STEP) + 2;
  const ys = new Float32Array(n);

  // base grade: gentle hilltop → rolling slope → eases out to flat before the pond
  const p1 = r() * TAU, p2 = r() * TAU, p3 = r() * TAU;
  const ease = Math.min(1700, len * 0.22);
  const grade = (x: number): number => {
    if (x <= 0) return 0.035;
    if (x >= len) return 0;
    let g = 0.262 + 0.075 * Math.sin((x / 3300) * TAU + p1) + 0.045 * Math.sin((x / 1450) * TAU + p2) + 0.02 * Math.sin((x / 610) * TAU + p3);
    g = 0.035 + (g - 0.035) * smooth(x / 650);
    g *= 1 - smooth((x - (len - ease)) / ease);
    return g;
  };

  // kickers
  const kickers: Kicker[] = [];
  {
    let k = opts.fast ? 1300 : 1700;
    const last = len - (opts.fast ? 1500 : 2300);
    while (k < last) {
      kickers.push({ lip: k, start: k - RAMP, end: k + KICK_DROP });
      k += opts.fast ? 1500 + r() * 300 : 2600 + r() * 900;
    }
  }
  const nearKicker = (x: number, pad: number) => kickers.some((kk) => x > kk.start - pad && x < kk.end + pad);

  // bumps (soft humps), away from kickers
  const bumps: { x: number; a: number; s: number }[] = [];
  for (let x = 700 + r() * 300; x < len - 900; x += 380 + r() * 420) {
    if (nearKicker(x, 380)) continue;
    bumps.push({ x, a: 12 + r() * 16, s: 90 + r() * 80 });
  }

  // integrate
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const x = minX + i * STEP;
    if (i > 0) acc += grade(x - STEP / 2) * STEP;
    let y = acc;
    for (const b of bumps) {
      const u = (x - b.x) / b.s;
      if (u > -3 && u < 3) y -= b.a * Math.exp(-u * u);
    }
    for (const kk of kickers) {
      if (x > kk.start && x <= kk.lip) { const t = (x - kk.start) / RAMP; y -= KICK_H * t * t; }
      else if (x > kk.lip && x < kk.end) { const t = (x - kk.lip) / KICK_DROP; y -= KICK_H * (1 - t) * (1 - t); }
    }
    ys[i] = y;
  }
  // shift so y(0) = 0
  const y0 = ys[Math.round((0 - minX) / STEP)];
  for (let i = 0; i < n; i++) ys[i] -= y0;

  const yAt = (x: number): number => {
    const f = (x - minX) / STEP;
    let i = Math.floor(f);
    if (i < 0) return ys[0] - (minX - x) * 0.035; // left of the map: keep the hilltop grade
    if (i >= n - 1) i = n - 2;
    const t = f - i;
    return ys[i] + (ys[i + 1] - ys[i]) * t;
  };
  const slopeAt = (x: number): number => (yAt(x + 6) - yAt(x - 6)) / 12;

  const route: Route = {
    seed, len, stopX, pondA, pondB, minX, maxX, kickers, hopSpots: [], stars: [], botSeconds: 0,
    y: yAt, slope: slopeAt,
  };

  // hop spots: stretches away from kickers where a little arc of stars waits in the air
  const hopSpots: number[] = [];
  for (let i = 0; i + 1 < kickers.length + 1; i++) {
    const a = i === 0 ? 900 : kickers[i - 1].end + 250;
    const b = i < kickers.length ? kickers[i].start - 450 : len - 900;
    if (b - a > 500) hopSpots.push(a + (b - a) * (0.35 + r() * 0.3));
  }
  if (!opts.fast && hopSpots.length < 4) hopSpots.push(len - 1300);
  route.hopSpots = hopSpots.sort((a, b) => a - b);

  placeStars(route, r);
  return route;
}

/** Bot ride (hops at every kicker lip and every hop spot) → star arcs follow the real jump curves. */
function placeStars(route: Route, r: () => number): void {
  const triggers = [
    ...route.kickers.map((k) => ({ x: k.lip - 26, kind: 'kicker' as const })),
    ...route.hopSpots.map((x) => ({ x, kind: 'hop' as const })),
  ].sort((a, b) => a.x - b.x);
  const rider = new Rider(route);
  rider.start();
  let ti = 0;
  let cur: { kind: 'kicker' | 'hop'; pts: { x: number; y: number; h: number }[] } | null = null;
  const arcs: { kind: 'kicker' | 'hop'; pts: { x: number; y: number; h: number }[] }[] = [];
  let t = 0;
  while (!rider.stopped && t < 400) {
    let hop = false;
    if (ti < triggers.length && rider.x >= triggers[ti].x) {
      if (rider.onGround) { hop = true; cur = { kind: triggers[ti].kind, pts: [] }; }
      ti++;
    }
    const ev = rider.step(PHYS.DT, { hop, hold: false });
    t += PHYS.DT;
    if (cur && !rider.onGround) {
      const cy = rider.y - PHYS.CENTER;
      cur.pts.push({ x: rider.x, y: cy, h: route.y(rider.x) - cy });
    }
    if (cur && ev.landed) { arcs.push(cur); cur = null; }
  }
  route.botSeconds = t;

  const stars: StarSpot[] = [];
  for (const a of arcs) {
    // keep only the high part of the jump (unreachable without hopping)
    const minH = a.kind === 'kicker' ? 150 : 118;
    const hi = a.pts.filter((p) => p.h >= minH);
    if (hi.length < 6) continue;
    const n = 3;
    for (let k = 0; k < n; k++) {
      const p = hi[Math.round(((k + 0.5) / n) * (hi.length - 1))];
      stars.push({ x: p.x, y: p.y, kind: a.kind });
    }
  }
  // trail stars just above the snow: you get them by simply riding
  const blocked = (x: number) =>
    route.kickers.some((k) => x > k.start - 420 && x < k.end + 380) || route.hopSpots.some((h) => x > h - 300 && x < h + 700);
  const groups = route.len > 10000 ? 7 : 3;
  let placed = 0;
  for (let tries = 0; placed < groups && tries < 200; tries++) {
    const x0 = 500 + r() * (route.len - 1500);
    const span = 3 * 95;
    if (blocked(x0) || blocked(x0 + span)) continue;
    if (stars.some((s) => s.kind === 'trail' && Math.abs(s.x - x0) < 900)) continue;
    for (let k = 0; k < 4; k++) {
      const x = x0 + k * 95;
      stars.push({ x, y: route.y(x) - PHYS.CENTER - 4, kind: 'trail' });
    }
    placed++;
  }
  route.stars = stars.sort((a, b) => a.x - b.x);
}

// ───────────── physics ─────────────
export interface StepInput { hop: boolean; hold: boolean }
export interface StepEvents {
  hopped?: boolean;
  /** tap on a kicker ramp: the pop will fire at the lip */
  queued?: boolean;
  /** popped off a kicker lip */
  kicked?: boolean;
  /** left the ground on its own (kicker lip, crest) */
  launched?: boolean;
  /** landed this step: airtime (s), normal impact speed, angle mismatch (rad) */
  landed?: { air: number; impact: number; mismatch: number };
  stopped?: boolean;
}

export class Rider {
  x = 0;
  y = 0;
  /** speed along the ground (when grounded) */
  v = 0;
  vx = 0;
  vy = 0;
  onGround = true;
  airT = 0;
  glideT = 0;
  gliding = false;
  braking = false;
  sinceGround = 0;
  started = false;
  stopped = false;
  /** visual pitch of the sled (rad, + = nose down) */
  angle = 0;
  /** lip x of a kicker pop queued by a tap on the ramp */
  queued: number | null = null;
  private lastLip: number | null = null;
  private hopUsed = false;
  private route: Route;
  constructor(route: Route) {
    this.route = route;
    this.y = route.y(0);
  }

  start(push = 140): void { this.started = true; this.v = Math.max(this.v, push); }

  /** horizontal speed (for HUD/tests) */
  get speed(): number { return this.onGround ? this.v : Math.hypot(this.vx, this.vy); }

  step(dt: number, inp: StepInput): StepEvents {
    const ev: StepEvents = {};
    if (!this.started || this.stopped) return ev;
    const R = this.route, P = PHYS;
    const finishing = this.x >= R.len;
    this.braking = false;
    this.gliding = false;

    if (this.onGround) {
      this.sinceGround = 0;
      const k = R.slope(this.x);
      const c = 1 / Math.sqrt(1 + k * k), s = k * c;
      const ramp = R.kickers.find((kk) => this.x > kk.start - 90 && this.x < kk.lip);
      if (inp.hop && ramp && !finishing) {
        // tap anywhere on a kicker ramp → the pop fires right at the lip (cozy timing)
        if (this.queued === null) ev.queued = true;
        this.queued = ramp.lip;
      } else if (inp.hop && !finishing && this.x < R.len - 250) {
        this.vx = this.v * c + P.HOP * s;
        this.vy = this.v * s - P.HOP * c;
        this.leave();
        this.hopUsed = true;
        ev.hopped = true;
        return ev;
      }
      if (finishing) {
        const left = R.stopX - this.x;
        if (left <= 1 || this.v < 4) {
          this.v = 0; this.stopped = true; ev.stopped = true;
        } else {
          const a = -(this.v * this.v) / (2 * left);
          this.v = Math.max(0, this.v + a * dt);
          this.x = Math.min(R.stopX, this.x + this.v * dt);
          this.y = R.y(this.x);
        }
        this.angle = Math.atan(k);
        return ev;
      }
      {
        this.braking = inp.hold && this.queued === null;
        let a = P.G * s - P.MU * P.G * c - P.CD * this.v * this.v;
        if (this.braking) a -= P.BRAKE;
        this.v += a * dt;
        const floor = this.braking ? P.VMIN_BRAKE : P.VMIN;
        if (this.v < floor) this.v = Math.min(floor, this.v + 220 * dt); // ease up to the floor, never stall
        this.v = Math.min(P.VMAX, this.v);
        const vx = this.v * c, vy = this.v * s;
        const nx = this.x + vx * dt;
        const yb = this.y + vy * dt + 0.5 * P.G * dt * dt;
        const yg = R.y(nx);
        if (this.queued !== null && nx >= this.queued) {
          this.kick(this.queued);
          ev.hopped = true;
          ev.kicked = true;
          return ev;
        }
        if (yg - yb > 0.9 && nx < R.len) {
          const lip = R.kickers.find((kk) => Math.abs(kk.lip - nx) < 30);
          this.lastLip = lip ? lip.lip : null;
          // the snow falls away faster than gravity can follow: airborne (kicker lip / crest)
          this.vx = vx;
          this.vy = vy + P.G * dt;
          this.x = nx;
          this.y = yb;
          this.leave();
          ev.launched = true;
        } else {
          this.x = nx;
          this.y = yg;
          this.angle = Math.atan(R.slope(this.x));
        }
        return ev;
      }
    }

    // ── airborne ──
    this.sinceGround += dt;
    if (inp.hop && this.sinceGround < P.COYOTE && this.x < R.len - 250 && !this.hopUsed) {
      // a late tap right after leaving the ground still counts: full pop after a kicker lip
      if (this.lastLip !== null) { this.kick(this.lastLip, false); ev.kicked = true; }
      else {
        const k = R.slope(this.x), c = 1 / Math.sqrt(1 + k * k), s = k * c;
        this.vx += P.HOP * 0.85 * s;
        this.vy = Math.min(this.vy, 0) - P.HOP * 0.85 * c;
      }
      ev.hopped = true;
      this.hopUsed = true;
    }
    let g = P.G;
    if (inp.hold && this.glideT < P.GLIDE_MAX && this.vy > -140) {
      g *= P.GLIDE_K;
      this.glideT += dt;
      this.gliding = true;
    }
    this.vy += g * dt;
    const sp = Math.hypot(this.vx, this.vy);
    this.vx -= P.CD_AIR * this.vx * sp * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.airT += dt;
    // nose follows the flight path, a bit lazily; gliding keeps it level
    const target = Math.atan2(this.vy, Math.max(60, this.vx)) * (this.gliding ? 0.25 : 0.7);
    this.angle += (target - this.angle) * Math.min(1, dt * (this.gliding ? 5 : 3));
    const yg = R.y(this.x);
    if (this.y >= yg) {
      const k = R.slope(this.x), c = 1 / Math.sqrt(1 + k * k), s = k * c;
      const along = this.vx * c + this.vy * s;
      const impact = -this.vx * s + this.vy * c;
      const ground = Math.atan(k);
      ev.landed = { air: this.airT, impact: Math.max(0, impact), mismatch: Math.abs(this.angle - ground) };
      this.v = Math.max(along, this.x < R.len ? P.VMIN : 40);
      this.y = yg;
      this.onGround = true;
      this.lastLip = null;
      this.airT = 0;
      this.glideT = 0;
    }
    return ev;
  }

  /** Pop off a kicker lip: velocity along the ramp + a boosted hop along the ramp's normal. */
  private kick(lip: number, snap = true): void {
    const R = this.route, P = PHYS;
    const k = R.slope(lip - 10), c = 1 / Math.sqrt(1 + k * k), s = k * c;
    const v = this.onGround ? this.v : Math.hypot(this.vx, this.vy);
    if (snap) { this.x = lip; this.y = R.y(lip); }
    const hop = P.HOP * P.KICK_HOP;
    this.vx = v * c + hop * s;
    this.vy = v * s - hop * c;
    this.queued = null;
    this.lastLip = null;
    this.leave();
    this.hopUsed = true;
  }

  private leave(): void {
    this.hopUsed = false;
    this.onGround = false;
    this.airT = 0;
    this.glideT = 0;
    this.sinceGround = 0;
  }
}

/** Next kicker lip ahead of x (or null). */
export function nextKicker(route: Route, x: number): Kicker | null {
  return route.kickers.find((k) => k.lip > x) ?? null;
}

/** Quality = share of the route's stars collected (0..1). Stars: ≥0.75 ★★★, ≥0.4 ★★, else ★ (never 0). */
export function qualityOf(got: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(1, got / total)) : 1;
}
export function starsOf(q: number): 1 | 2 | 3 {
  return q >= 0.75 ? 3 : q >= 0.4 ? 2 : 1;
}
