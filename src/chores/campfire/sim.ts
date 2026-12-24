/**
 * THE FIRE. A small real simulation, no Phaser in here: rigid sticks and logs (two-point Verlet capsules that fall asleep),
 * 3–6 burning nodes along each of them, and a coarse grid of air that carries flame and heat upwards.
 * Coordinates: x = 0 is the middle of the hearth, y = 0 the ground, up is NEGATIVE (screen style). Units are game pixels.
 *
 * What makes one fire unlike another comes out of five rules, nothing is scripted per "build":
 *   1. air: a node with many neighbours chokes (smoke, slow), a node in the open burns bright and fast;
 *   2. heat rises: what stands above a flame catches, what lies beside it hardly does → a tent flares, a flat pile creeps;
 *   3. thick wood cannot burn alone: it needs the glow of another burning surface next to it → two fat logs keep each other alive;
 *   4. damp wood must steam itself dry first;
 *   5. burnt wood gets thinner, snaps and falls → supports give way, embers pile up, and embers give heat without flame.
 */
export type Kind = 'bark' | 'stick' | 'cone' | 'log' | 'round' | 'big' | 'resin' | 'bough' | 'potato';
export interface KindDef { L: number; r: number; n: number; mass: number; ign: number; burn: number; gas: number; self: number; ember: number; smoke: number; hold: 'end' | 'mid' }
export const KINDS: Record<Kind, KindDef> = {
  bark:   { L: 62,  r: 7,  n: 3, mass: 0.16, ign: 0.24, burn: 9,   gas: 1.5,  self: 0.62, ember: 0.03, smoke: 0.35, hold: 'mid' },
  stick:  { L: 156, r: 7,  n: 6, mass: 0.42, ign: 0.36, burn: 34,  gas: 0.8,  self: 0.4,  ember: 0.1, smoke: 0.35, hold: 'end' },
  cone:   { L: 0,   r: 14, n: 1, mass: 0.5,  ign: 0.34, burn: 17,  gas: 1.7,  self: 0.5,  ember: 0.16, smoke: 0.3, hold: 'mid' },
  log:    { L: 208, r: 17, n: 6, mass: 1.5,  ign: 0.4, burn: 78,  gas: 1.25,  self: 0.29, ember: 0.34, smoke: 0.55, hold: 'mid' },
  round:  { L: 0,   r: 18, n: 1, mass: 1.4,  ign: 0.4, burn: 70,  gas: 1.6,  self: 0.32, ember: 0.42, smoke: 0.5, hold: 'mid' },
  big:    { L: 270, r: 25, n: 6, mass: 3.4,  ign: 0.42, burn: 240, gas: 0.85, self: 0.2,  ember: 0.5, smoke: 0.7, hold: 'mid' },
  resin:  { L: 74,  r: 9,  n: 3, mass: 0.4,  ign: 0.28, burn: 32,  gas: 2.3,  self: 0.75, ember: 0.1, smoke: 0.5, hold: 'mid' },
  bough:  { L: 150, r: 12, n: 5, mass: 0.34, ign: 0.4,  burn: 13,  gas: 1.1,  self: 0.4,  ember: 0.02, smoke: 3.2, hold: 'mid' },
  potato: { L: 0,   r: 15, n: 1, mass: 1.2,  ign: 9,    burn: 1e9, gas: 0,    self: 0,    ember: 0,    smoke: 0, hold: 'mid' },
};
export interface Node { k: number; T: number; m: number; f: number; on: boolean; x: number; y: number; o: number; crowd: number }
export interface Piece {
  id: number; kind: Kind; ax: number; ay: number; bx: number; by: number; pax: number; pay: number; pbx: number; pby: number; L: number; r: number; nodes: Node[];
  asleep: boolean; still: number; held: boolean; planted: boolean; rest: { p: Piece; r: number; x: number; y: number }[]; restR: number; rot: number; dead: boolean; look: number; cook: number; ash: number; drops: number; spin: number;
}
export type Ev = { t: 'snap' | 'fall' | 'catch' | 'gone' | 'pop' | 'hiss' | 'land' | 'burnt'; x: number; y: number; kind: Kind; v: number };

export const CELL = 16, NX = 30, NY = 36, X0 = -NX * CELL / 2, BINS = 26, BX0 = -BINS * 8;
const cl = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const DT = 1 / 60;

export class Fire {
  pieces: Piece[] = [];
  F = new Float32Array(NX * NY); T = new Float32Array(NX * NY); private F2 = new Float32Array(NX * NY); private T2 = new Float32Array(NX * NY);
  /** extra air from breath, and its sideways push */
  A = new Float32Array(NX * NY); U = new Float32Array(NX * NY);
  /** ember bed: mass and how brightly it glows, per 16-px column */
  E = new Float32Array(BINS); G = new Float32Array(BINS);
  wind = 0; shield: { x: number; on: boolean } = { x: 0, on: false }; sleet = 0;
  match: { x: number; y: number; on: boolean } = { x: 0, y: 0, on: false };
  /** smoothed read-outs, all ≈ 0..1 */
  light = 0; smoke = 0; embers = 0; height = 0; flame = 0; t = 0; cones = 0;
  ev: Ev[] = []; private acc = 0; private tick = 0; private ids = 1; private rnd: () => number;
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }

  // ───────────── pieces ─────────────
  make(kind: Kind, x: number, y: number, ang = 0, wet = 0): Piece {
    const d = KINDS[kind], L = d.L * (kind === 'stick' ? 0.86 + this.rnd() * 0.24 : 1), h = L / 2, c = Math.cos(ang) * h, s = Math.sin(ang) * h;
    const p: Piece = { id: this.ids++, kind, ax: x - c, ay: y - s, bx: x + c, by: y + s, pax: x - c, pay: y - s, pbx: x + c, pby: y + s, L, r: d.r, nodes: [], asleep: false, still: 0, held: false, planted: false, rest: [], restR: d.r, rot: this.rnd() * 6, dead: false, look: Math.floor(this.rnd() * 3), cook: 0, ash: 0, drops: 0, spin: 0 };
    for (let k = 0; k < d.n; k++) p.nodes.push({ k, T: 0, m: wet, f: 1, on: false, x, y, o: 1, crowd: 0 });
    this.place(p); this.pieces.push(p); return p;
  }
  remove(p: Piece): void { p.dead = true; this.pieces = this.pieces.filter((q) => q !== p); }
  private place(p: Piece): void { const n = p.nodes.length; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, q = p.nodes[i]; q.x = p.ax + (p.bx - p.ax) * t; q.y = p.ay + (p.by - p.ay) * t; } }
  fuel(p: Piece): number { let s = 0; for (const n of p.nodes) s += n.f; return s / KINDS[p.kind].n; }
  burning(p: Piece): number { let s = 0; for (const n of p.nodes) if (n.on) s++; return s / Math.max(1, p.nodes.length); }
  heat(p: Piece): number { let s = 0; for (const n of p.nodes) s = Math.max(s, n.T); return s; }
  wake(p: Piece): void { if (p.asleep) { p.asleep = false; p.planted = false; p.still = 0; p.pax = p.ax; p.pay = p.ay; p.pbx = p.bx; p.pby = p.by; } }

  /** Finger holds a piece: sticks by the upper end (they hang and pivot on whatever they touch), logs by the middle. */
  hold(p: Piece, x: number, y: number): void {
    p.held = true; this.wake(p);
    if (!p.L) { p.ax += (x - p.ax) * 0.5; p.ay += (Math.min(-p.r, y) - p.ay) * 0.5; p.bx = p.ax; p.by = p.ay; return; }
    if (KINDS[p.kind].hold === 'end') { p.ax += (x - p.ax) * 0.5; p.ay += (Math.min(-p.r - 2, y) - p.ay) * 0.5; return; }
    const mx = (p.ax + p.bx) / 2, my = (p.ay + p.by) / 2, dx = (x - mx) * 0.4, dy = (Math.min(-p.r, y) - my) * 0.4, lvl = (p.by - p.ay) * 0.12;
    p.ax += dx; p.bx += dx; p.ay += dy + lvl; p.by += dy - lvl;
  }
  /** swap the ends, so that `a` is always the one in the hand */
  flip(p: Piece): void { [p.ax, p.bx, p.ay, p.by, p.pax, p.pbx, p.pay, p.pby] = [p.bx, p.ax, p.by, p.ay, p.pbx, p.pax, p.pby, p.pay]; p.nodes.reverse(); }
  release(p: Piece, vx = 0, vy = 0): void {
    p.held = false; const lim = (v: number) => cl(v, -900, 900) * DT;
    if (p.L && KINDS[p.kind].hold === 'end') { // a steep stick with its foot on the ground is pushed into the snow and stays
      const [tx, ty, fx, fy] = p.ay < p.by ? [p.ax, p.ay, p.bx, p.by] : [p.bx, p.by, p.ax, p.ay], a = Math.atan2(fy - ty, Math.abs(tx - fx));
      if (fy > -p.r - 9 && a > 0.5 && Math.abs(vx) < 500) { p.asleep = true; p.planted = true; p.pax = p.ax; p.pay = p.ay; p.pbx = p.bx; p.pby = p.by; this.settle(p); return; }
    }
    p.pax = p.ax - lim(vx); p.pbx = p.bx - lim(vx); p.pay = p.ay - lim(vy); p.pby = p.by - lim(vy);
  }
  private settle(p: Piece): void { p.restR = p.r; p.rest = []; for (const q of this.pieces) if (q !== p && !q.held) { const c = closest(p, q); if (c.d < p.r + q.r + 4) p.rest.push({ p: q, r: q.r, x: (q.ax + q.bx) / 2, y: (q.ay + q.by) / 2 }); } }

  private physics(): void {
    const P = this.pieces;
    if (this.tick % 8 === 0) for (const p of P) if (p.asleep) {
      let up = p.restR - p.r > (p.L ? 3 : 4);
      if (p.planted) { const foot = p.ay > p.by ? p.nodes[0] : p.nodes[p.nodes.length - 1]; if (foot && foot.f < 0.3) up = true; else up = false; }
      else for (const c of p.rest) if (c.p.dead || c.r - c.p.r > 3.5 || Math.hypot((c.p.ax + c.p.bx) / 2 - c.x, (c.p.ay + c.p.by) / 2 - c.y) > 4) { up = true; break; }
      if (up) this.wake(p);
    }
    for (const p of P) {
      if (p.asleep) continue;
      const g = 1500 * DT * DT, dm = 0.985, vmax = 22, v = (a: number, b: number) => cl((a - b) * dm, -vmax, vmax);
      const ax = p.ax + v(p.ax, p.pax), ay = p.ay + v(p.ay, p.pay) + g; p.pax = p.ax; p.pay = p.ay; p.ax = ax; p.ay = ay;
      if (p.L) { const bx = p.bx + v(p.bx, p.pbx), by = p.by + v(p.by, p.pby) + g; p.pbx = p.bx; p.pby = p.by; p.bx = bx; p.by = by; } else { p.bx = p.ax; p.by = p.ay; p.pbx = p.pax; p.pby = p.pay; }
    }
    for (let it = 0; it < 5; it++) for (const p of P) {
      if (p.asleep) continue;
      if (p.L) { const dx = p.bx - p.ax, dy = p.by - p.ay, d = Math.hypot(dx, dy) || 1, e = (d - p.L) / d / 2, endHeld = p.held && KINDS[p.kind].hold === 'end', wa = endHeld ? 0.1 : 1, wb = endHeld ? 1.9 : 1; p.ax += dx * e * wa; p.ay += dy * e * wa; p.bx -= dx * e * wb; p.by -= dy * e * wb; }
      const gnd = (a: 'a' | 'b') => {
        const y = a === 'a' ? p.ay : p.by; if (y <= -p.r) return;
        const px = a === 'a' ? p.pax : p.pbx, py = a === 'a' ? p.pay : p.pby, x = a === 'a' ? p.ax : p.bx, vy = y - py;
        if (it === 0 && vy > 4.5 && !p.held) this.ev.push({ t: 'land', x, y: 0, kind: p.kind, v: vy });
        const nx = x - (x - px) * (p.held ? 0.15 : p.L ? 0.75 : 0.25);
        if (a === 'a') { p.ay = -p.r; p.ax = nx; p.pay = p.ay + vy * 0.12; } else { p.by = -p.r; p.bx = nx; p.pby = p.by + vy * 0.12; }
      };
      gnd('a'); if (p.L) gnd('b'); else { p.bx = p.ax; p.by = p.ay; p.pbx = p.pax; p.pby = p.pay; }
      for (const q of P) {
        if (q === p || (!q.asleep && q.id > p.id && !q.held)) continue;
        // thin sticks may cross in front of each other a little, like in a real tent
        const thin = p.kind === 'stick' && q.kind === 'stick' ? 0.55 : 0.95, R = (p.r + q.r) * thin;
        if (Math.min(p.ax, p.bx) - R > Math.max(q.ax, q.bx) || Math.max(p.ax, p.bx) + R < Math.min(q.ax, q.bx) || Math.min(p.ay, p.by) - R > Math.max(q.ay, q.by) || Math.max(p.ay, p.by) + R < Math.min(q.ay, q.by)) continue;
        const c = closest(p, q); if (c.d >= R) continue;
        let nx = c.px - c.qx, ny = c.py - c.qy; const l = Math.hypot(nx, ny);
        if (l < 0.01) { nx = 0; ny = -1; } else { nx /= l; ny /= l; }
        const pen = Math.min(R - c.d, 10), wq = q.asleep || q.held ? 0 : 0.5, wp = 1 - wq, s = c.s, k = pen / ((1 - s) * (1 - s) + s * s);
        const mvx = (p.ax - p.pax) * (1 - s) + (p.bx - p.pbx) * s, mvy = (p.ay - p.pay) * (1 - s) + (p.by - p.pby) * s, tv = (-mvx * ny + mvy * nx) * (p.held ? 0.05 : 0.5);
        p.ax += (nx * k * wp + ny * tv) * (1 - s); p.ay += (ny * k * wp - nx * tv) * (1 - s); p.bx += (nx * k * wp + ny * tv) * s; p.by += (ny * k * wp - nx * tv) * s;
        // being pushed out of an overlap must not turn into speed: otherwise a snapped stick is shot across the clearing
        const nv = mvx * nx + mvy * ny, keep = Math.max(0, k * wp - Math.max(0, -nv)); p.pax += nx * keep * (1 - s); p.pay += ny * keep * (1 - s); p.pbx += nx * keep * s; p.pby += ny * keep * s;
        if (!p.L) { const e = nx * pen * wp + ny * tv, f = ny * pen * wp - nx * tv; p.pax = p.pbx = (p.pax - nx * keep * (1 - s)) + nx * keep; p.pay = p.pby = (p.pay - ny * keep * (1 - s)) + ny * keep; p.ax = p.bx = p.pax - nx * keep + mvx + e; p.ay = p.by = p.pay - ny * keep + mvy + f; }
        if (wq) { const u = c.u, kq = pen * wq / ((1 - u) * (1 - u) + u * u); q.ax -= nx * kq * (1 - u); q.ay -= ny * kq * (1 - u); q.bx -= nx * kq * u; q.by -= ny * kq * u; if (!q.L) { q.bx = q.ax = q.pax + (q.ax - q.pax) - nx * kq * u; q.by = q.ay = q.ay - ny * kq * u; } }
        if (it === 0 && !p.held && mvy > 4.5) this.ev.push({ t: 'land', x: c.px, y: c.py, kind: p.kind, v: mvy });
      }
    }
    for (const p of P) {
      if (p.asleep) continue; const vx = p.ax - p.pax, sp = Math.abs(vx) + Math.abs(p.ay - p.pay) + Math.abs(p.bx - p.pbx) + Math.abs(p.by - p.pby);
      p.spin = vx / p.r; p.rot += p.spin;
      if (sp > 30) this.wakeNear(p);
      p.still = sp < 0.55 && !p.held ? p.still + 1 : Math.max(0, p.still - 2);
      if (p.still > 14) { p.asleep = true; this.settle(p); }
      if (p.L > 40 && !p.held && Math.abs(p.ax - p.bx) < 12) p.ax += (p.id % 2 ? 0.5 : -0.5); const wall = 172; for (const e of ['a', 'b'] as const) { if (e === 'a' && Math.abs(p.ax) > wall && !p.held) p.ax += Math.sign(-p.ax) * 2; if (e === 'b' && Math.abs(p.bx) > wall && !p.held) p.bx += Math.sign(-p.bx) * 2; }
      this.place(p);
    }
  }
  private wakeNear(p: Piece): void { for (const q of this.pieces) if (q.asleep && !q.planted && q !== p && q.kind !== 'big' && closest(p, q).d < p.r + q.r) this.wake(q); }

  /** The poker (or a clumsy finger): shoves what it touches and stirs the embers. Returns how much it met. */
  poke(x: number, y: number, dx: number, dy: number): number {
    let hit = 0;
    for (const p of this.pieces) {
      if (p.held) continue; const c = closest({ ax: x, ay: y, bx: x, by: y } as Piece, p); if (c.d > p.r + 12) continue;
      this.wake(p); const m = p.kind === 'big' ? 0.12 : p.kind === 'log' ? 0.3 : 0.55, u = p.L ? c.u : 0.5, ix = cl(dx, -14, 14) * m, iy = cl(dy, -14, 14) * m; p.pax -= ix * (1 - u) * 1.4; p.pay -= iy * (1 - u) * 1.4; p.pbx -= ix * u * 1.4; p.pby -= iy * u * 1.4; hit += this.burning(p) > 0 || this.heat(p) > 0.3 ? 1 : 0.2;
    }
    this.air(x, y, 46, 0.35); if (y > -40) { const b = Math.floor((x - BX0) / 16); if (b >= 0 && b < BINS && this.E[b] > 0.1) hit += this.E[b] * 0.5; }
    return hit;
  }
  private air(x: number, y: number, r: number, a: number, ux = 0): void {
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const dx = X0 + (i + 0.5) * CELL - x, dy = -(j + 0.5) * CELL - y, d2 = (dx * dx + dy * dy) / (r * r); if (d2 < 1) { const k = i + j * NX, q = (1 - d2) * a; this.A[k] = Math.min(1.5, this.A[k] + q); if (ux) this.U[k] = cl(this.U[k] + ux * q, -260, 260); } }
  }
  /** Breath: slow feeds the fire, too fast blows small flames out. (dx, dy) = finger travel this frame. */
  blow(x: number, y: number, dx: number, dy: number, dt: number): 'soft' | 'hard' {
    const v = Math.hypot(dx, dy) / Math.max(dt, 0.004), hard = v > 1700;
    this.air(x + dx * 2, y + dy * 2, 78, hard ? 0.05 : 0.16 * cl(v / 130, 0.25, 1), cl(dx * 26, -260, 260));
    if (hard) for (const p of this.pieces) for (const n of p.nodes) if (n.on && p.kind !== 'log' && p.kind !== 'big' && Math.hypot(n.x - x, n.y - y) < 60) n.T -= 0.09 / KINDS[p.kind].mass * 0.42;
    return hard ? 'hard' : 'soft';
  }
  private at(a: Float32Array, x: number, y: number): number {
    const u = (x - X0) / CELL - 0.5, v = -y / CELL - 0.5; if (u < -0.5 || u > NX - 0.5 || v > NY - 0.5) return 0;
    const i = cl(Math.floor(u), 0, NX - 2), j = cl(Math.floor(v), 0, NY - 2), s = cl(u - i), t = cl(v - j), k = i + j * NX;
    return (a[k] * (1 - s) + a[k + 1] * s) * (1 - t) + (a[k + NX] * (1 - s) + a[k + NX + 1] * s) * t;
  }
  /** air temperature: ≈ 0.3 warm, 0.6 toasting, 1+ in the flame */
  heatAt(x: number, y: number): number { return this.at(this.T, x, y) + this.emberHeat(x, y); }
  flameAt(x: number, y: number): number { return this.at(this.F, x, y); }
  emberAt(x: number): number { const u = (x - BX0) / 16 - 0.5, i = Math.floor(u), s = u - i; return (this.E[i] ?? 0) * (1 - s) + (this.E[i + 1] ?? 0) * s; }
  glowAt(x: number): number { const u = (x - BX0) / 16 - 0.5, i = Math.floor(u), s = u - i; return (this.G[i] ?? 0) * (1 - s) + (this.G[i + 1] ?? 0) * s; }
  private emberHeat(x: number, y: number): number { const h = -y; return h > 90 ? 0 : Math.min(0.85, this.emberAt(x) * this.glowAt(x) * 0.7) * (1 - h / 90); }
  private windAt(x: number, y: number): number { let w = this.wind * (0.35 + Math.min(1, -y / 160)); if (this.shield.on && Math.sign(this.wind) * (x - this.shield.x) > 0) w *= 0.12; return w; }

  // ───────────── heat ─────────────
  private burn(dt: number): void {
    const P = this.pieces, all: { p: Piece; n: Node; d: KindDef }[] = [];
    for (const p of P) for (const n of p.nodes) all.push({ p, n, d: KINDS[p.kind] });
    let smoke = 0, cones = 0;
    for (const a of all) {
      const { p, n, d } = a; let rad = 0, crowd = 0;
      if (p.held) { n.crowd = 0; }
      for (const b of all) if (b.p !== p) { const dx = b.n.x - n.x, dy = b.n.y - n.y; if (dx > 62 || dx < -62 || dy > 62 || dy < -62) continue; const q = Math.hypot(dx, dy); if (q > 62) continue; if (q < 27) crowd++; if (b.n.T > 0.35) rad += (b.n.T - 0.2) * (1 - q / 62) * (b.p.kind === 'log' || b.p.kind === 'big' || b.p.kind === 'round' ? 0.36 : 0.13); }
      n.crowd = crowd; const w = this.windAt(n.x, n.y), breath = this.at(this.A, n.x, n.y);
      n.o = cl(1.22 - 0.13 * crowd - (n.y > -p.r - 5 && p.L > 100 && Math.abs(p.by - p.ay) < 40 ? 0.18 : 0) + breath * 0.9 + Math.abs(w) / 400, 0.12, 2);
      let amb = this.at(this.T, n.x, n.y) * 0.92 + Math.min(0.62, rad) + this.emberHeat(n.x, n.y) * 0.9;
      if (this.match.on) { const q = Math.hypot(this.match.x - n.x, this.match.y - n.y); if (q < 34 + d.r) amb += 1.0; }
      if (n.on) amb += d.self * (0.45 + 0.55 * Math.min(1.5, n.o)) * (n.f > 0.35 ? 1 : 0.75);
      const at = Math.abs(n.k - p.nodes[0].k), L0 = p.nodes[at - 1], R0 = p.nodes[at + 1]; amb += Math.max(0, (L0 ? L0.T : 0) - n.T) * 0.16 + Math.max(0, (R0 ? R0.T : 0) - n.T) * 0.16;
      amb -= this.sleet * 0.1 + Math.abs(w) / 2600;
      let rate = 1.05 / d.mass; if (amb < n.T) rate *= 0.55;
      n.T += (amb - n.T) * Math.min(1, rate * dt);
      if (n.m > 0.02) { if (n.T > 0.3) { const q = n.T - 0.3; n.m = Math.max(0, n.m - q * dt * 0.42); n.T -= q * Math.min(1, dt * 5 * Math.min(1, n.m * 3)); smoke += 0.5; if (this.rnd() < dt * 0.7) this.ev.push({ t: 'hiss', x: n.x, y: n.y, kind: p.kind, v: 0.4 }); } } else if (this.sleet > 0 && !n.on) n.m += this.sleet * dt * 0.004;
      n.T = cl(n.T, 0, 1.6);
      const was = n.on; n.on = n.f > 0 && d.burn < 1e6 && n.m < 0.16 && (was ? n.T > d.ign * 0.72 : n.T > d.ign);
      if (n.on && !was) this.ev.push({ t: 'catch', x: n.x, y: n.y, kind: p.kind, v: 1 });
      if (n.on) {
        const r = cl((0.25 + 0.75 * n.o) * (0.45 + 0.6 * n.T), 0.2, 1.9); n.f = Math.max(0, n.f - (dt * r) / d.burn);
        const vol = n.f > 0.3 ? 1 : n.f / 0.3 * 0.5; this.put(this.F, n.x, n.y - p.r * 0.6, d.gas * r * vol * cl(n.o * 1.3) * dt * 7.5); this.put(this.T, n.x, n.y, d.gas * r * dt * 1.6);
        const b = Math.floor((n.x - BX0) / 16); if (b >= 0 && b < BINS && -n.y < 150) { this.E[b] = Math.min(1.5, this.E[b] + (d.ember * r * dt) / 11 * (n.f < 0.6 ? 1.5 : 0.6)); this.G[b] = Math.max(this.G[b], 0.75); }
        if (n.o < 0.55) smoke += d.smoke * (0.75 - n.o) * 1.8; smoke += d.smoke > 1 ? d.smoke * 0.5 : 0.015;
        if (p.kind === 'cone') cones++;
        const crackle = p.kind === 'cone' ? 3.2 : p.kind === 'bough' ? 5 : p.kind === 'resin' ? 1.6 : 0.16; if (this.rnd() < dt * crackle) this.ev.push({ t: 'pop', x: n.x, y: n.y, kind: p.kind, v: p.kind === 'cone' ? 1 : 0.5 });
      } else if (n.T > 0.24 && n.f > 0 && d.burn < 1e6) smoke += d.smoke * (n.T - 0.2) * 1.3;
      if (p.kind === 'potato') { const h = this.emberHeat(n.x, n.y) * 1.1 + 0.05, fl = this.at(this.F, n.x, n.y); const c0 = p.cook; p.cook += dt * (h > 0.12 ? h * 0.12 : 0) + dt * Math.min(0.075, fl * 0.05) + (Math.abs(n.x) < 150 ? dt * 0.028 * Math.min(1, Math.sqrt(this.light)) : 0); p.ash += dt * Math.min(0.06, fl * 0.035); if (c0 < 1.75 && p.cook >= 1.75) this.ev.push({ t: 'burnt', x: n.x, y: n.y, kind: p.kind, v: 1 }); }
    }
    // thinner, shorter, broken, gone
    for (const p of [...P]) {
      if (p.kind === 'potato') continue; const d = KINDS[p.kind], f = p.nodes.reduce((s, n) => s + n.f, 0) / Math.max(1, p.nodes.length); p.r = d.r * (0.52 + 0.48 * f);
      if (p.held) continue; const N = p.nodes, cut = (from: number, to: number) => { const n = N.length, ax = p.ax + (p.bx - p.ax) * (from / n), ay = p.ay + (p.by - p.ay) * (from / n), bx = p.ax + (p.bx - p.ax) * (to / n), by = p.ay + (p.by - p.ay) * (to / n); return { ax, ay, bx, by, L: (p.L * (to - from)) / n, nodes: N.slice(from, to) }; };
      if (!N.some((n) => n.f > 0)) { const c = N[0] ?? { x: p.ax, y: p.ay }; this.ev.push({ t: 'gone', x: c.x, y: c.y, kind: p.kind, v: d.r / 25 }); this.remove(p); continue; }
      if (!p.L) continue;
      let a = 0, b = N.length; while (a < b - 1 && N[a].f <= 0) a++; while (b > a + 1 && N[b - 1].f <= 0) b--;
      const mid = p.kind === 'bark' ? -1 : N.findIndex((n, i) => i > a && i < b - 1 && n.f < 0.1);
      if (a > 0 || b < N.length) { const c = cut(a, b); Object.assign(p, c, { pax: c.ax, pay: c.ay, pbx: c.bx, pby: c.by }); if (!p.planted || a > 0 || b < N.length) this.wake(p); this.place(p); }
      else if (mid > 0) {
        const c1 = cut(0, mid), c2 = cut(mid + 1, N.length), n = N[mid]; this.ev.push({ t: 'snap', x: n.x, y: n.y, kind: p.kind, v: d.r / 17 });
        const q: Piece = { ...p, ...c2, id: this.ids++, rest: [], asleep: false, planted: false, still: 0, pax: c2.ax, pay: c2.ay, pbx: c2.bx, pby: c2.by }; this.pieces.push(q);
        Object.assign(p, c1, { pax: c1.ax, pay: c1.ay, pbx: c1.bx, pby: c1.by, asleep: false, planted: false, still: 0 }); this.place(p); this.place(q);
      }
    }
    // the bed of embers
    let em = 0; for (let b = 0; b < BINS; b++) { const x = BX0 + (b + 0.5) * 16, br = this.at(this.A, x, -10) + Math.abs(this.windAt(x, -20)) / 500, hot = this.at(this.T, x, -12); this.G[b] += (cl(0.42 + br * 0.9 + hot * 0.35 - this.sleet * 0.12, 0, 1.4) - this.G[b]) * dt * 1.4; this.E[b] = Math.max(0, this.E[b] - dt * (0.007 + this.E[b] * 0.0085 * (0.5 + this.G[b]))); em += this.E[b] * this.G[b]; if (this.E[b] > 0.05) this.put(this.T, x, -14, this.E[b] * this.G[b] * dt * 0.7); }
    if (this.match.on) this.put(this.F, this.match.x, this.match.y - 6, dt * 1.6);
    this.air2(dt);
    let sum = 0, top = 0; for (let j = 0; j < NY; j++) { let row = 0; for (let i = 0; i < NX; i++) row = Math.max(row, this.F[i + j * NX]), sum += Math.min(1.2, this.F[i + j * NX]); if (row > 0.3) top = j + 1; }
    const e = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, dt * k);
    this.flame = e(this.flame, sum / 62, 3); this.embers = e(this.embers, em / 5.5, 2); this.light = e(this.light, cl(Math.pow(sum / 62, 0.8) + Math.min(0.16, em * 0.028), 0, 1.4), 3); this.height = e(this.height, top * CELL, 3); this.smoke = e(this.smoke, cl(smoke / 5.5, 0, 1.3), 0.9); this.cones = cones;
  }
  private put(a: Float32Array, x: number, y: number, v: number): void {
    const u = (x - X0) / CELL - 0.5, w = Math.max(0, -y / CELL - 0.5), i = Math.floor(u), j = Math.floor(w); if (i < 0 || i >= NX - 1 || j >= NY - 1) return;
    const s = u - i, t = w - j, k = i + j * NX; a[k] += v * (1 - s) * (1 - t); a[k + 1] += v * s * (1 - t); a[k + NX] += v * (1 - s) * t; a[k + NX + 1] += v * s * t;
  }
  private air2(dt: number): void {
    const { F, T, F2, T2, A, U } = this, tt = this.t, kF = Math.exp(-dt * 1.55), kT = Math.exp(-dt * 1.75), kA = Math.exp(-dt * 1.1), kU = Math.exp(-dt * 2.6);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = i + j * NX, x = X0 + (i + 0.5) * CELL, y = -(j + 0.5) * CELL, l = i > 1 ? T[k - 2] : 0, r = i < NX - 2 ? T[k + 2] : 0, h = Math.min(1.5, T[k]);
      const vy = 46 + 235 * Math.sqrt(h), ux = this.windAt(x, y) + U[k] + cl(r - l, -1, 1) * 92 + Math.sin(tt * 2.3 + y * 0.021) * (6 + -y * 0.05) + Math.sin(tt * 5.1 + y * 0.05 + x * 0.03) * 13;
      const sx = x - ux * dt, sy = y + vy * dt; if (sy > 0) { F2[k] = F[k] * 0.72 * kF; T2[k] = T[k] * 0.72 * kT; continue; }
      let f = this.at(F, sx, sy), t = this.at(T, sx, sy); f = Math.max(0, f * kF - dt * 0.34); t = t * kT + f * dt * 2.3;
      F2[k] = Math.min(2.2, f); T2[k] = Math.min(1.5, t);
    }
    this.F = F2; this.F2 = F; this.T = T2; this.T2 = T; for (let k = 0; k < A.length; k++) { A[k] *= kA; U[k] *= kU; }
  }

  step(dt: number): void {
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= DT) { this.acc -= DT; this.t += DT; this.tick++; this.physics(); if (this.tick % 2 === 0) this.burn(DT * 2); }
  }
}

/** Closest points of two capsules' axes. s along p, u along q. */
function closest(p: Piece, q: Piece): { d: number; px: number; py: number; qx: number; qy: number; s: number; u: number } {
  const d1x = p.bx - p.ax, d1y = p.by - p.ay, d2x = q.bx - q.ax, d2y = q.by - q.ay, rx = p.ax - q.ax, ry = p.ay - q.ay, a = d1x * d1x + d1y * d1y, e = d2x * d2x + d2y * d2y, f = d2x * rx + d2y * ry; let s = 0, u = 0;
  if (a < 1e-6 && e < 1e-6) { /* two points */ } else if (a < 1e-6) u = cl(f / e); else { const c = d1x * rx + d1y * ry; if (e < 1e-6) s = cl(-c / a); else { const b = d1x * d2x + d1y * d2y, den = a * e - b * b; s = den > 1e-6 * a * e ? cl((b * f - c * e) / den) : 0.5; u = (b * s + f) / e; if (u < 0) { u = 0; s = cl(-c / a); } else if (u > 1) { u = 1; s = cl((b - c) / a); } } }
  const px = p.ax + d1x * s, py = p.ay + d1y * s, qx = q.ax + d2x * u, qy = q.ay + d2y * u; return { d: Math.hypot(px - qx, py - qy), px, py, qx, qy, s, u };
}
