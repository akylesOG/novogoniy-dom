/**
 * THE CRANK (pure). A heavy flywheel behind a relaxed thumb: circle anywhere near it, big or small, and the wheel is pushed along;
 * let go and it runs on; circle slower and it follows lazily; rest the thumb on it and it stops; circle back and it turns back.
 * Speed is in turns per second.
 */
export class Crank {
  w = 0; angle = -0.6; held = false;
  private mx = 0; private my = 0; private fx = 0; private fy = 0; private turn = 0; private wf = 0; private still = 0; private slip = 0; private pts: { x: number; y: number; d: number; h: number }[] = []; private hx = 0; private hy = 0; private head = NaN; private sum = 0; private locked = false;
  constructor(public x: number, public y: number) {}
  grab(x: number, y: number): void { this.held = true; this.fx = x; this.fy = y; this.mx = this.x; this.my = this.y; this.turn = 0; this.still = 0; this.wf = this.w; this.pts = []; this.hx = x; this.hy = y; this.head = NaN; this.sum = 0; this.locked = false; this.aim(); }
  /** the thumb may circle anywhere: after one round the middle of ITS circle is taken for the axle; before that a lazy little circle is read by how its path bends */
  move(x: number, y: number): void {
    if (!this.held) return; const ds = Math.hypot(x - this.fx, y - this.fy); if (ds < 0.5) return; const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v)); this.still = 0;
    let bend = 0; const hd = Math.hypot(x - this.hx, y - this.hy); if (hd > 7) { const h = Math.atan2(y - this.hy, x - this.hx); if (!Number.isNaN(this.head)) { bend = wrap(h - this.head); if (Math.abs(bend) > 1.9) bend = 0; } this.head = h; this.sum += bend; this.pts.push({ x, y, d: hd, h: this.sum }); this.hx = x; this.hy = y; if (this.pts.length > 240) this.pts.shift(); }
    const D = Math.hypot(x - this.x, y - this.y), a = wrap(Math.atan2(y - this.my, x - this.mx) - Math.atan2(this.fy - this.my, this.fx - this.mx)), R = Math.hypot(x - this.mx, y - this.my);
    this.turn += !this.locked && (D < 62 || D > 165) ? bend : a * Math.min(1, R / 22); this.fx = x; this.fy = y;
    let i = this.pts.length - 1; while (i >= 0 && Math.abs(this.sum - this.pts[i].h) < 2 * Math.PI) i--;
    if (i >= 0) { let sx = 0, sy = 0, n = 0; for (let q = i + 1; q < this.pts.length; q++) { const p = this.pts[q]; sx += p.x * p.d; sy += p.y * p.d; n += p.d; } const k = this.locked ? 0.12 : 1; this.locked = true; this.mx += (sx / n - this.mx) * k; this.my += (sy / n - this.my) * k; this.pts.splice(0, Math.max(0, i - 40)); }
    this.aim();
  }
  release(): void { this.held = false; }
  private aim(): void { let d = Math.atan2(this.fy - this.my, this.fx - this.mx) - this.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); this.slip = d; }
  /** advances the wheel; returns turns made */
  update(dt: number): number {
    if (dt <= 0) return 0;
    if (this.held) {
      const inst = this.turn / (2 * Math.PI) / dt; this.turn = 0; this.still += dt; this.wf += (inst - this.wf) * (1 - Math.exp(-dt / 0.06));
      if (this.still > 0.13) { this.w *= Math.exp(-dt / 0.16); this.wf = 0; if (Math.abs(this.w) < 0.012) this.w = 0; }
      else { const same = this.wf * this.w >= 0, tau = !same ? 0.12 : Math.abs(this.wf) >= Math.abs(this.w) ? 0.085 : 0.42; this.w += (this.wf - this.w) * (1 - Math.exp(-dt / tau)); }
    } else { const s = Math.sign(this.w), v = Math.abs(this.w); this.w = s * Math.max(0, v - (v / 17 + 0.011) * dt); if (Math.abs(this.w) < 0.03) this.w *= Math.exp(-dt / 0.3); if (Math.abs(this.w) < 0.004) this.w = 0; }
    this.w = Math.max(-1.35, Math.min(1.35, this.w)); const d = this.w * dt; this.angle += d * 2 * Math.PI;
    if (this.held) { const e = this.slip * (1 - Math.exp(-dt / 0.07)); this.angle += e; this.slip -= e; this.slip *= 0.995; }
    return d;
  }
}
