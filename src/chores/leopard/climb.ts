import { inIce, pointOn, type Hold, type Wall } from './wall';

/**
 * THE CLIMBER'S BODY, pure numbers (no Phaser). A heavy chest on springs hangs from two hands and pushes with two feet that look for support by themselves.
 * You move one hand; the chest leans after it, rises only as far as the feet can push, and swings back when the hand has bitten.
 */
export const ARM = 142, LEG = 114, SH = { x: 20, y: -26 }, HIP = { x: 12, y: 42 };
export interface Pt { x: number; y: number }
export interface Hand extends Pt { hold: Hold | null; /** where it was before the drag */ from: Hold | null; fx: number; fy: number; near: Hold | null; shake: number; stretch: number; axe: boolean }
export interface Foot extends Pt { sx: number; sy: number; tx: number; ty: number; t: number; good: number; hold: Hold | null }
export interface Env { wind: number; shelter: boolean; cold: number; warm: number; crampons: boolean }
export type Ev = { t: 'grip'; h: Hold; i: number; q: number } | { t: 'let'; i: number; h: Hold | null } | { t: 'near'; h: Hold } | { t: 'foot'; i: number; good: boolean; x: number; y: number } | { t: 'slip' } | { t: 'jump' } | { t: 'catch'; v: number } | { t: 'clip'; h: Hold } | { t: 'bounce'; v: number } | { t: 'find'; h: Hold; i: number } | { t: 'strike'; x: number; y: number; q: number };
const cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), len = Math.hypot, P0: Pt = { x: 0, y: 0 };

export class Climber {
  x: number; y: number; vx = 0; vy = 0; tilt = 0; grip = 1; mode: 'wall' | 'rope' = 'wall'; sup = 1; strain = 0; airT = 0;
  readonly hands: Hand[]; readonly feet: Foot[]; anchor: Hold | null = null; R = 200; pumped = 0;
  /** finger: a hand follows it (world point), or the body is pulled */
  drag = -1; want: Pt = { x: 0, y: 0 }; pull: Pt | null = null; stuck = false; ground = true; frozen = false; /** snow he stands on: the foot of the wall, or a camp */ floor: number;
  readonly ev: Ev[] = []; private scan = 0; private strikes: Hold[] = []; private nid = 90000; /** how near a glint the axe must land to bite well */ iceCatch = 16;
  constructor(readonly w: Wall, x: number) {
    this.x = x; this.floor = w.ground; this.y = w.ground - 152; const mk = (s: number): Hand => ({ x: x + s * 46, y: this.y + 30, hold: null, from: null, fx: 0, fy: 0, near: null, shake: 0, stretch: 0, axe: false }), ft = (s: number): Foot => ({ x: x + s * 18, y: w.ground, sx: 0, sy: 0, tx: x + s * 18, ty: w.ground, t: 1, good: 1, hold: null }); this.hands = [mk(-1), mk(1)]; this.feet = [ft(-1), ft(1)];
  }
  shoulder(i: number, o: Pt): Pt { const s = i ? 1 : -1, c = Math.cos(this.tilt), n = Math.sin(this.tilt); o.x = this.x + s * SH.x * c - SH.y * n; o.y = this.y + s * SH.x * n + SH.y * c; return o; }
  hip(i: number, o: Pt): Pt { const s = i ? 1 : -1, c = Math.cos(this.tilt * 0.8), n = Math.sin(this.tilt * 0.8); o.x = this.x + s * HIP.x * c - HIP.y * n; o.y = this.y + s * HIP.x * n + HIP.y * c; return o; }
  get held(): number { return (this.hands[0].hold ? 1 : 0) + (this.hands[1].hold ? 1 : 0); }
  /** the hand that would answer a finger here */
  pick(x: number, y: number): number { const [a, b] = this.hands; if (this.held === 1) return a.hold ? 1 : 0; const da = len(a.x - x, a.y - y), db = len(b.x - x, b.y - y); if (Math.abs(da - db) < 26) return x < (a.x + b.x) / 2 ? (a.x <= b.x ? 0 : 1) : a.x <= b.x ? 1 : 0; return da < db ? 0 : 1; }
  start(i: number): void { const h = this.hands[i]; this.drag = i; this.stuck = false; h.from = h.hold; h.fx = h.x; h.fy = h.y; h.near = null; this.want.x = h.x; this.want.y = h.y; if (h.hold) { this.ev.push({ t: 'let', i, h: h.hold }); h.hold = null; } }
  /** best thing to hold near a point */
  find(x: number, y: number, r: number, i: number): Hold | null {
    const o = this.hands[1 - i]; let best: Hold | null = null, bd = r * r;
    for (const k of this.w.holds) { if (k.gone || (k.y - y > 700 && !k.seg)) continue; pointOn(k, x, y, P0); const d = (P0.x - x) ** 2 + (P0.y - y) ** 2 - (k.kind === 'find' ? 900 : 0); if (d >= bd) continue; if (o.hold === k) { if (!k.seg) continue; if (len(P0.x - o.x, P0.y - o.y) < 34) continue; } bd = d; best = k; }
    return best;
  }
  /** finger up */
  drop(): void {
    const i = this.drag; this.drag = -1; this.pull = null; if (i < 0 || this.stuck) { this.stuck = false; return; } const h = this.hands[i];
    if (h.near) { this.take(i, h.near); return; }
    const f = inIce(this.w, h.x, h.y); if (f) { this.strike(i, f.glints); return; }
    if (this.mode === 'rope') return; if (h.from && !h.from.gone && this.reach(i, h.from, h.fx, h.fy)) { h.hold = h.from; h.x = h.fx; h.y = h.fy; this.ev.push({ t: 'grip', h: h.from, i, q: -1 }); }
  }
  private reach(i: number, k: Hold, x: number, y: number): boolean { this.shoulder(i, P0); void k; return len(P0.x - x, P0.y - y) < ARM * 1.25; }
  private take(i: number, k: Hold): void {
    const h = this.hands[i]; if (k.kind === 'find') { k.gone = true; h.near = null; this.ev.push({ t: 'find', h: k, i }); if (h.from && !h.from.gone && this.mode === 'wall') { h.hold = h.from; h.x = h.fx; h.y = h.fy; } return; }
    pointOn(k, h.x, h.y, P0); h.x = P0.x; h.y = P0.y; h.hold = k; h.near = null; if (this.mode === 'rope') { this.mode = 'wall'; this.grip = Math.max(this.grip, 0.7); for (const f of this.feet) f.t = 1; } this.ground = false; this.ev.push({ t: 'grip', h: k, i, q: k.q });
  }
  private strike(i: number, glints: { x: number; y: number; r: number }[]): void {
    const h = this.hands[i]; let q = 0.4, gx = h.x, gy = h.y, b = 1e9; for (const g of glints) { const d = len(g.x - h.x, g.y - h.y); if (d < b) { b = d; if (d < g.r + this.iceCatch) { q = 0.92; gx = g.x; gy = g.y; } } } if (q > 0.5) { h.x += (gx - h.x) * 0.8; h.y += (gy - h.y) * 0.8; }
    const k: Hold = { id: this.nid++, kind: 'axe', x: h.x, y: h.y, q, sec: -1, line: -1, load: 0 }; this.w.holds.push(k); this.strikes.push(k); if (this.strikes.length > 9) { const old = this.strikes.shift()!; if (old !== this.hands[0].hold && old !== this.hands[1].hold) { old.gone = true; const at = this.w.holds.indexOf(old); if (at >= 0) this.w.holds.splice(at, 1); } else this.strikes.unshift(old); }
    this.ev.push({ t: 'strike', x: h.x, y: h.y, q }); this.take(i, k);
  }
  /** let everything go: by accident, or on purpose with a push */
  slip(own = false, vx = 0): void {
    for (const h of this.hands) { h.hold = null; h.near = null; } this.drag = -1; this.stuck = false; this.pull = null; if (!this.anchor) { this.grip = 0.6; this.mode = 'wall'; this.ground = true; this.vx = 0; this.ev.push({ t: 'slip' }); return; }
    this.mode = 'rope'; this.airT = 0; this.R = cl(len(this.x - this.anchor.x, this.y - this.anchor.y), 165, 235); this.vx += vx; this.vy = Math.max(this.vy, -120); this.ev.push({ t: own ? 'jump' : 'slip' }); for (const f of this.feet) { f.good = 0; f.hold = null; }
  }
  break(k: Hold): void { k.gone = true; for (const h of this.hands) { if (h.hold === k) h.hold = null; if (h.from === k) h.from = null; if (h.near === k) h.near = null; } }

  step(dt: number, env: Env): void {
    if (this.frozen) return; const n = Math.max(1, Math.ceil(dt / 0.009)); for (let i = 0; i < n; i++) this.tick(dt / n, env); this.feetStep(dt, env); this.clip();
  }
  private clip(): void { for (const k of this.w.holds) if (k.kind === 'piton' && k !== this.anchor && k.y < (this.anchor?.y ?? 1e9) && this.mode === 'wall' && this.y - k.y < 190 && this.held > 0) { this.anchor = k; this.ev.push({ t: 'clip', h: k }); } }
  private tick(dt: number, env: Env): void {
    const [a, b] = this.hands, d = this.drag, S = P0, blow = env.shelter ? env.wind * 0.08 : env.wind;
    if (this.mode === 'rope') return this.swing(dt, blow, S);
    const n = this.held; if (!n && !this.ground) { this.slip(); return; }
    // ---- where the body wants to hang
    let tx: number, ty: number, k = 62; const c = 7.6;
    if (n === 2) { tx = (a.x + b.x) / 2; ty = (a.y + b.y) / 2 + 124 - Math.min(40, Math.abs(a.x - b.x) * 0.16); ty = Math.max(ty, Math.min(a.y, b.y) + 96); }
    else if (n === 1) { const h = a.hold ? a : b; tx = h.x + (a.hold ? 15 : -15); ty = h.y + 126; }
    else { tx = this.x; ty = this.floor - 152; if (d >= 0) tx = cl(this.want.x, 60, 660); }
    const base = { x: tx, y: ty };
    if (d >= 0 && !this.stuck) { // lean after the free hand
      const h = this.hands[d], sx = base.x + (d ? SH.x : -SH.x), sy = base.y + SH.y, dx = this.want.x - sx, dy = this.want.y - sy, L = len(dx, dy), over = Math.max(0, L - ARM * 0.72); tx += (dx / (L || 1)) * over; ty += (dy / (L || 1)) * over;
      const hold = this.hands[1 - d]; if (hold.hold) ty = Math.max(ty, hold.y + 78 - 64 * this.sup); else ty = Math.max(ty, this.floor - 168); void h; k = 74;
    }
    if (this.pull && n) { const dx = this.pull.x, dy = this.pull.y, L = len(dx, dy) || 1, m = Math.min(L, 92); tx += (dx / L) * m; ty += (dy / L) * m * 0.7; k = 90; }
    this.vx += ((tx - this.x) * k - this.vx * c) * dt + blow * (n === 2 ? 330 : 620) * dt; this.vy += ((ty - this.y) * k - this.vy * c * 1.15) * dt; this.x += this.vx * dt; this.y += this.vy * dt;
    // ---- arms do not stretch
    for (let i = 0; i < 2; i++) { const h = this.hands[i]; if (!h.hold) continue; this.shoulder(i, S); const dx = h.x - S.x, dy = h.y - S.y, L = len(dx, dy); h.stretch = L / ARM; if (L > ARM) { const m = (L - ARM) / L; this.x += dx * m; this.y += dy * m; const v = (this.vx * dx + this.vy * dy) / L; if (v < 0) { this.vx -= (dx / L) * v; this.vy -= (dy / L) * v; } } }
    this.x = cl(this.x, 34, 686); this.tilt += (cl((tx - base.x) * 0.0032 + this.vx * 0.0011, -0.42, 0.42) - this.tilt) * Math.min(1, dt * 9);
    this.moveHand(dt, blow);
    // ---- strength
    let load = n === 2 ? 0 : 0.3; for (const h of this.hands) if (h.hold) load += ((1 - h.hold.q) * 0.62 + cl((h.stretch - 0.9) / 0.1) * 0.3) / Math.max(1, n * 0.8); if (d >= 0) load += cl((this.hands[d].stretch - 0.92) / 0.08) * 0.3; load += (1 - this.sup) * 0.26 + Math.abs(blow) * (n === 2 && this.sup > 0.6 ? 0.18 : 0.75); if (!n) load = 0; this.strain += (load - this.strain) * Math.min(1, dt * 5);
    if (load < 0.36) this.grip = Math.min(1, this.grip + dt * (0.36 - load) * 1.15 * (env.shelter ? 1.6 : 1) * env.warm); else this.grip -= ((dt * (load - 0.32) * 0.17) / env.warm) * env.cold;
    for (let i = 0; i < 2; i++) { const h = this.hands[i]; h.shake = h.hold ? cl((load - 0.55) * 0.9 + (0.45 - this.grip) * 1.6) : cl((h.stretch - 0.96) * 14) * (d === i ? 0.7 : 0); }
    if (this.grip <= 0) this.slip();
  }
  private moveHand(dt: number, blow: number): void {
    const d = this.drag; for (let i = 0; i < 2; i++) {
      const h = this.hands[i], S = this.shoulder(i, { x: 0, y: 0 }); if (h.hold) continue; let wx: number, wy: number;
      if (d === i) { wx = this.want.x + blow * 40; wy = this.want.y; } else { wx = S.x + (i ? 30 : -30) + this.vx * 0.05; wy = S.y + 122; }
      let dx = wx - S.x, dy = wy - S.y, L = len(dx, dy); h.stretch = L / ARM; if (L > ARM) { dx *= ARM / L; dy *= ARM / L; }
      wx = S.x + dx; wy = S.y + dy;
      if (d === i) { const ok = (k: Hold | null) => { if (!k) return false; pointOn(k, wx, wy, P0); return len(P0.x - S.x, P0.y - S.y) < ARM + 14; }; let k = this.find(wx, wy, h.near ? 58 : 46, i); if (!ok(k)) k = null; if (k !== h.near) { h.near = k; if (k) this.ev.push({ t: 'near', h: k }); } if (k) { pointOn(k, wx, wy, P0); wx = P0.x; wy = P0.y; } h.axe = !k && !!inIce(this.w, wx, wy); if (k?.kind === 'find' && len(h.x - wx, h.y - wy) < 24) { k.gone = true; h.near = null; this.ev.push({ t: 'find', h: k, i }); } } else h.axe = false;
      const q = Math.min(1, dt * (h.near ? 30 : 22)); h.x += (wx - h.x) * q; h.y += (wy - h.y) * q;
      const ex = h.x - S.x, ey = h.y - S.y, E = len(ex, ey); if (E > ARM + 14) { h.x = S.x + (ex / E) * (ARM + 14); h.y = S.y + (ey / E) * (ARM + 14); }
    }
  }
  private swing(dt: number, blow: number, S: Pt): void {
    const A = this.anchor!, d = this.drag; this.airT += dt; this.vy += 1050 * dt; if (d >= 0 && !this.stuck) this.vx += cl(this.want.x - this.x, -190, 190) * 3.1 * dt; if (this.pull) this.vx += cl(this.pull.x, -170, 170) * 3.4 * dt; this.vx += blow * 260 * dt; this.vx *= 1 - 0.32 * dt; this.vy *= 1 - 0.2 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.airT > 1.6 && this.R > 126) this.R -= dt * 20 * (1 + this.pumped * 5);
    const dx = this.x - A.x, dy = this.y - 8 - A.y, L = len(dx, dy); if (L > this.R) { const nx = dx / L, ny = dy / L, v = this.vx * nx + this.vy * ny; this.x = A.x + nx * this.R; this.y = A.y + ny * this.R + 8; if (v > 0) { if (v > 160) this.ev.push({ t: 'catch', v }); const e = v > 160 ? 1.22 : 1; this.vx -= nx * v * e; this.vy -= ny * v * e; } }
    const [xl, xr] = this.w.edge(this.y); for (const [lim, s] of [[Math.max(48, xl), -1], [Math.min(672, xr), 1]]) if ((this.x - lim) * s > 0) { this.x = lim; if (this.vx * s > 60) { this.ev.push({ t: 'bounce', v: Math.abs(this.vx) }); this.vx *= -0.55; } else this.vx = Math.min(0, this.vx * s) * s; }
    this.tilt += (cl(-(this.x - A.x) / this.R, -1, 1) * -0.55 - this.tilt) * Math.min(1, dt * 7); this.grip = Math.min(1, this.grip + dt * 0.16); this.moveHand(dt, 0); void S;
    if (d >= 0 && !this.stuck) { const h = this.hands[d]; if (h.near && len(h.x - P0.x, h.y - P0.y) < 400) { pointOn(h.near, h.x, h.y, P0); if (len(P0.x - h.x, P0.y - h.y) < 24) { this.take(d, h.near); this.stuck = true; } } }
  }
  private feetStep(dt: number, env: Env): void {
    this.scan -= dt; const H: Pt = { x: 0, y: 0 }, rope = this.mode === 'rope', look = this.scan <= 0; if (look) this.scan = 0.09; let sup = 0;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], s = i ? 1 : -1; this.hip(i, H);
      if (rope) { const sw = Math.sin(this.airT * 5 + i * 2) * 10, tx = H.x - this.vx * 0.05 + s * 9 + sw, ty = H.y + 92; f.x += (tx - f.x) * Math.min(1, dt * 10); f.y += (ty - f.y) * Math.min(1, dt * 12); f.good = 0; continue; }
      if (look && f.t >= 1) {
        const hx = H.x + s * 15, d = len(f.tx - H.x, f.ty - H.y), bad = d > LEG || d < 40 || (f.tx - this.x) * s < -34, other = this.feet[1 - i]; let bx = 0, by = 0, bc = 62, bh: Hold | null = null;
        const tryAt = (x: number, y: number, k: Hold | null, bias = 0) => { const L = len(x - H.x, y - H.y); if (L > LEG - 3 || y < H.y + 30 || len(x - other.tx, y - other.ty) < 15) return; const c = Math.abs(L - 88) * 0.75 + Math.abs(x - hx) * 0.55 + bias; if (c < bc) { bc = c; bx = x; by = y; bh = k; } };
        if (H.y + LEG > this.floor - 4) tryAt(cl(hx, H.x - 40, H.x + 40), this.floor, null, -14);
        for (const k of this.w.holds) { if (k.gone || k.kind === 'icicle' || k.kind === 'find' || k.kind === 'piton' || (!k.seg && (k.y < H.y || k.y > H.y + LEG))) continue; pointOn(k, hx, H.y + 88, H2); tryAt(H2.x, H2.y, k, k.kind === 'tiny' ? 12 : 0); }
        for (const c of this.w.chimneys) if (H.y > c.y0 - 60 && H.y + 60 < c.y1 + 40) tryAt(c.x + s * 66, cl(H.y + 62, c.y0, c.y1), null, -10);
        if (env.crampons) { const q = inIce(this.w, hx, H.y + 86); if (q) tryAt(hx, H.y + 86, null, 14); }
        if (bc < 62 && (bad || f.good < 1 || len(bx - f.tx, by - f.ty) > 46) && this.feet[1 - i].t >= 0.6) this.stepTo(i, bx, by, 1, bh); else if (bc >= 62 && (bad || (f.good === 1 && f.hold?.gone))) this.stepTo(i, H.x + s * 17, H.y + 88, 0, null);
      }
      if (f.t < 1) { f.t = Math.min(1, f.t + dt * 6.2); const e = f.t * f.t * (3 - 2 * f.t); f.x = f.sx + (f.tx - f.sx) * e; f.y = f.sy + (f.ty - f.sy) * e - Math.sin(f.t * Math.PI) * 7; if (f.t >= 1) this.ev.push({ t: 'foot', i, good: f.good > 0, x: f.x, y: f.y }); } else { f.x = f.tx; f.y = f.ty; }
      sup += f.good ? 0.5 : env.crampons ? 0.3 : 0.18; const L = len(f.x - H.x, f.y - H.y); if (L > LEG + 6) { f.x = H.x + ((f.x - H.x) / L) * (LEG + 6); f.y = H.y + ((f.y - H.y) / L) * (LEG + 6); }
    }
    this.sup += ((rope ? 0 : sup) - this.sup) * Math.min(1, dt * 9);
  }
  private stepTo(i: number, x: number, y: number, good: number, k: Hold | null): void { const f = this.feet[i]; f.sx = f.x; f.sy = f.y; f.tx = x; f.ty = y; f.t = 0; f.good = good; f.hold = k; }
  /** stand on snow, both hands free */
  stand(x: number, floor: number): void { for (const h of this.hands) { h.hold = h.from = h.near = null; } this.drag = -1; this.pull = null; this.floor = floor; this.ground = true; this.mode = 'wall'; this.x = x; this.y = floor - 152; this.vx = this.vy = this.tilt = 0; this.grip = 1; this.frozen = false; for (const [i, f] of this.feet.entries()) { f.t = 1; f.good = 1; f.hold = null; f.x = f.tx = x + (i ? 18 : -18); f.y = f.ty = floor; } for (const [i, h] of this.hands.entries()) { h.x = x + (i ? 40 : -40); h.y = floor - 110; } }
}
const H2: Pt = { x: 0, y: 0 };
