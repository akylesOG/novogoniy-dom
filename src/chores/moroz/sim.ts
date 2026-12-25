/**
 * NIGHT OF PRESENTS — the rules of the roofs, without a single picture (pure, deterministic, fixed step).
 * What you draw is a chain of nodes. Lifted finger: whatever touches a roof freezes to it, the rest is a rigid lump of ice that drops,
 * tumbles and freezes where it comes to rest. Snegurochka is a circle with her own mind: she walks, hops, slides and waits at edges.
 */
export type Kind = 'ice' | 'fluff' | 'ring' | 'aurora';
export type Gift = 'box' | 'ball' | 'tower' | 'kitten' | 'heavy' | 'light';
export type Mood = 'clear' | 'windy' | 'thaw' | 'frost';
type Mat = 'roof' | 'dome' | 'wall' | 'cloth' | 'board' | Kind;
export interface Roof { x0: number; x1: number; y: number; t?: 'flat' | 'gable' | 'dome'; h?: number; /** thickness: a balcony or a beam, not a house down to the street */ f?: number; /** which way she goes from here */ dir?: 1 | -1; tag?: string }
export interface LevelDef {
  id: string; roofs: Roof[]; /** x on roof 0 */ start: number; goal: { x: number; roof: number }; gift: Gift; magic: number; par: number;
  star?: [number, number]; secret?: [number, number]; quiet?: boolean;
  heat?: { x: number; y: number; r: number; lamp?: boolean }[]; steam?: { x: number; y: number; w: number; h: number }[];
  wind?: { dir: 1 | -1; on: number; off: number; f: number }; water?: { x0: number; x1: number; y: number };
  cat?: { x: number; roof: number }; lines?: { ax: number; ay: number; bx: number; by: number }[]; bell?: { x: number; y: number; opens?: boolean };
  ledge?: { x0: number; x1: number; y: number; pile: Roof }; pigeons?: [number, number]; reveller?: { x: number; y: number; to: [number, number] };
  sky?: boolean; hint?: string;
}
export interface Node { id: number; x: number; y: number; r: number; hp: number; k: Kind; cost: number; age: number; hot: number; root: boolean; stress: number; /** free of charge, grown on steam */ fat: boolean }
export interface Stroke { id: number; k: Kind; nodes: Node[]; state: 'live' | 'fall' | 'set'; vx: number; vy: number; w: number; rest: number; age: number; ties: { a: Node; b: Node }[] }
export interface Seg { ax: number; ay: number; bx: number; by: number; mat: Mat; roof: number; on: boolean }
export interface Ev { e: 'snap' | 'set' | 'melt' | 'break' | 'creak' | 'land' | 'fall' | 'back' | 'bounce' | 'slide' | 'edge' | 'blocked' | 'slip' | 'star' | 'secret' | 'deliver' | 'topple' | 'catEye' | 'catWake' | 'bell' | 'freeze' | 'ledge' | 'pile' | 'hop' | 'steam' | 'water' | 'gust' | 'rev' | 'revHome' | 'ballLost' | 'step' | 'loop' | 'ballHome'; x: number; y: number; v?: number }
export type Mode = 'walk' | 'slide' | 'air' | 'edge' | 'blocked' | 'gone' | 'happy' | 'restack';
export interface Actor { x: number; y: number; vx: number; vy: number; r: number; dir: 1 | -1; mode: Mode; nx: number; ny: number; ground: Mat | null; on: Stroke | null; node: Node | null; roof: number; air: number; ang: number; tries: number; ver: number; wait: number; spin: number; /** where she means to go, whatever the ice does to her */ head: 1 | -1; reach: number; /** bouncing on singing ice: she keeps pressing on */ spring: boolean; /** the ice she walked last, and the one that brought her to this roof */ last: number; from: number }

export const STEP = 1 / 120, GAP = 13, ICE = 9, GRAV = 1450, FLOOR = 770;
const WALK = 98, COST: Record<Kind, number> = { ice: 1, fluff: 0.85, ring: 1.35, aurora: 1.5 };
/** deg: how steep she can climb; from where she starts to slide; friction while sliding */
const FEEL: Record<Mat, { climb: number; slide: number; mu: number }> = {
  roof: { climb: 48, slide: 52, mu: 0.85 }, wall: { climb: 0, slide: 0, mu: 0.1 }, dome: { climb: 15, slide: 14, mu: 0.02 }, cloth: { climb: 0, slide: 90, mu: 0.2 }, board: { climb: 36, slide: 26, mu: 0.05 },
  ice: { climb: 35, slide: 17, mu: 0.018 }, fluff: { climb: 63, slide: 66, mu: 1 }, ring: { climb: 40, slide: 30, mu: 0.05 }, aurora: { climb: 90, slide: 90, mu: 0 },
};
const DEG = 180 / Math.PI, clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
let uid = 1;

export function roofTop(r: Roof): [number, number][] {
  if (r.t === 'gable') { const h = r.h ?? 60; return [[r.x0, r.y], [(r.x0 + r.x1) / 2, r.y - h], [r.x1, r.y]]; }
  if (r.t === 'dome') { const c = (r.x0 + r.x1) / 2, a = (r.x1 - r.x0) / 2, h = r.h ?? a, o: [number, number][] = []; for (let i = 0; i <= 14; i++) { const q = Math.PI - (i / 14) * Math.PI; o.push([c + Math.cos(q) * a, r.y - Math.sin(q) * h]); } return o; }
  return [[r.x0, r.y], [r.x1, r.y]];
}
/** height of a roof under x */
export function roofY(r: Roof, x: number): number { const p = roofTop(r); for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const [ax, ay] = p[i - 1], [bx, by] = p[i]; return ay + (by - ay) * clamp((x - ax) / (bx - ax || 1), 0, 1); } return p[p.length - 1][1]; }

export class Sim {
  t = 0; segs: Seg[] = []; strokes: Stroke[] = []; ev: Ev[] = []; ver = 0;
  a: Actor; ball: Actor | null = null; rev: Actor | null = null; revHome = false; gift: Gift; mood: Mood;
  low: number; star = false; secret = false; done = false; falls = 0; bells = 0; safe: { x: number; y: number; roof: number };
  tilt = 0; tiltV = 0; cat = { alert: 0, awake: false, eye: false }; ledge: 0 | 1 | 2 = 0; private ledgeT = 0; gust = 0; private gustOn = false; frozen: boolean[] = []; dead: Node[] = []; ballHome = false;
  private live: Stroke | null = null; private px = 0; private py = 0; private rx = 0; private ry = 0; private creakT = 0; private mew = 3; private uturn = 0; private stepT = 0; private spare = 0; private fallV = 0; private wet = false; private stuckT = 0; private stillT = 0; private stillX = 0; private lift = 0; private rnd = 7; private ballStill = 0; private home = { on: 0 };
  constructor(readonly d: LevelDef, o: { gift?: Gift; mood?: Mood; seed?: number } = {}) {
    this.gift = o.gift ?? d.gift; this.mood = o.mood ?? 'clear'; this.low = d.magic; this.rnd = o.seed ?? 7;
    d.roofs.forEach((r, i) => this.addRoof(r, i));
    for (const l of d.lines ?? []) { const n = 6; for (let i = 0; i < n; i++) { const p = (k: number): [number, number] => { const t = k / n; return [l.ax + (l.bx - l.ax) * t, l.ay + (l.by - l.ay) * t + 26 * 4 * t * (1 - t)]; }, [ax, ay] = p(i), [bx, by] = p(i + 1); this.segs.push({ ax, ay, bx, by, mat: 'cloth', roof: 100 + this.frozen.length, on: true }); } this.frozen.push(false); }
    if (d.ledge) { const l = d.ledge; this.segs.push({ ax: l.x0, ay: l.y, bx: l.x1, by: l.y, mat: 'roof', roof: 90, on: true }); const n = this.segs.length; this.addRoof(l.pile, 91); for (let i = n; i < this.segs.length; i++) this.segs[i].on = false; this.addRoof({ x0: l.pile.x0 + 12, x1: l.pile.x1 - 12, y: l.pile.y + 36 }, 92); }
    const y = roofY(d.roofs[0], d.start) - 15; this.a = actor(d.start, y, 15); this.safe = { x: d.start, y, roof: 0 }; this.a.dir = this.a.head = this.want(0);
    if (this.gift === 'ball') this.ball = actor(d.start + this.a.dir * 36, y - 1, 16);
    if (d.reveller) { this.rev = actor(d.reveller.x, d.reveller.y - 15, 15); this.rev.mode = 'blocked'; }
  }
  private addRoof(r: Roof, i: number): void {
    const p = roofTop(r), mat: Mat = r.t === 'dome' ? 'dome' : 'roof', b = r.f ? r.y + r.f : 900;
    for (let k = 1; k < p.length; k++) this.segs.push({ ax: p[k - 1][0], ay: p[k - 1][1], bx: p[k][0], by: p[k][1], mat, roof: i, on: true });
    this.segs.push({ ax: r.x0, ay: r.y, bx: r.x0, by: b, mat: 'wall', roof: i, on: true }, { ax: r.x1, ay: r.y, bx: r.x1, by: b, mat: 'wall', roof: i, on: true });
    if (r.f) this.segs.push({ ax: r.x0, ay: b, bx: r.x1, by: b, mat: 'wall', roof: i, on: true });
  }
  private say(e: Ev['e'], x = this.a.x, y = this.a.y, v?: number): void { this.ev.push({ e, x, y, v }); }
  private rand(): number { this.rnd = (this.rnd * 16807) % 2147483647; return (this.rnd % 10000) / 10000; }
  get magic(): number { let m = this.d.magic; for (const s of this.strokes) for (const n of s.nodes) m -= n.cost; return Math.max(0, m); }
  get drawing(): Stroke | null { return this.live; }
  goalAt(): [number, number] { const g = this.d.goal, r = this.d.roofs[g.roof]; return [g.x, roofY(r, g.x)]; }
  private want(roof: number): 1 | -1 { const r = this.d.roofs[roof]; if (r?.dir && roof !== this.d.goal.roof) return r.dir; if (this.d.sky) return this.a?.dir ?? 1; return this.d.goal.x >= (this.a?.x ?? this.d.start) ? 1 : -1; }

  // ───────────── drawing ─────────────
  /** nearest roof (or ice, or washing line) to a point; corners win */
  private near(x: number, y: number, R: number): [number, number] | null {
    let best = R, o: [number, number] | null = null;
    for (const s of this.segs) if (s.on && s.mat !== 'wall') { for (const [cx, cy] of [[s.ax, s.ay], [s.bx, s.by]]) { const d = Math.hypot(cx - x, cy - y) * 0.72; if (d < best) { best = d; o = [cx, cy]; } } const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, x, y), d = Math.hypot(cx - x, cy - y); if (d < best) { best = d; o = [cx, cy]; } }
    if (!o || best > R * 0.6) for (const s of this.segs) if (s.on && s.mat === 'wall') { const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, x, y), d = Math.hypot(cx - x, cy - y) * 1.25; if (d < best) { best = d; o = [cx, cy]; } }
    for (const s of this.strokes) if (s.state === 'set' && s !== this.live) for (const n of s.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < best - 6) { best = d; o = [n.x, n.y]; } }
    return o;
  }
  begin(k: Kind, x: number, y: number): boolean {
    if (this.live || this.done || this.magic < 20) return false; const p = this.near(x, y, 40); this.wet = false; this.lift = 0; this.live = { id: uid++, k, nodes: [], state: 'live', vx: 0, vy: 0, w: 0, rest: 0, age: 0, ties: [] };
    this.strokes.push(this.live); const [sx, sy] = p ?? [x, y]; this.px = this.rx = sx; this.py = this.ry = sy; this.put(sx, sy); if (p) this.say('snap', sx, sy); this.spare = 0; return true;
  }
  move(x: number, y: number): boolean {
    const l = this.live; if (!l) return false; const last = l.nodes[l.nodes.length - 1]; if (!last) return false;
    // the frost follows the finger with a little inertia: a shaky hand still grows a clean curve
    for (let i = 0; i < 60; i++) { const dx = x - this.px, dy = y - this.py, D = Math.hypot(dx, dy); if (D < 6) break; const q = Math.min(1, 7 / D); this.px += dx * q; this.py += dy * q; const e = Math.hypot(this.px - this.rx, this.py - this.ry); if (e >= GAP) { if (this.magic < GAP * COST[l.k] && !this.steamAt(this.px, this.py)) { this.end(); return false; } this.rx += ((this.px - this.rx) * GAP) / e; this.ry += ((this.py - this.ry) * GAP) / e; this.put(this.rx, this.ry); } }
    return true;
  }
  private steamAt(x: number, y: number): boolean { return (this.d.steam ?? []).some((s) => Math.abs(x - s.x) < s.w / 2 && y < s.y && y > s.y - s.h); }
  private put(x: number, y: number): void {
    const l = this.live!, w = this.d.water, first = !l.nodes.length; let cost = first ? 0 : GAP * COST[l.k], fat = false, root = false;
    if (this.steamAt(x, y)) { cost = 0; fat = true; if (this.spare < 1) { this.spare = 1; this.say('steam', x, y); } }
    this.lift = Math.max(0, this.lift - 1); if (w && x > w.x0 && x < w.x1 && Math.abs(y - w.y) < (this.wet ? 15 : this.spare < 2 ? 34 : 7)) { y = w.y; root = true; cost *= 0.35; this.wet = true; this.lift = 15; if (this.spare < 2) { this.spare = 2; this.say('water', x, y); } } else { if (w && this.wet && y < w.y) y = Math.min(w.y, y + this.lift); this.wet = false; }
    l.nodes.push({ id: uid++, x, y, r: ICE, hp: 1, k: l.k, cost, age: 0, hot: 0, root, stress: 0, fat }); this.ver++;
    // frost growing under her feet lifts her; she never ends up beneath her own bridge
    const A = this.a, m = l.nodes[l.nodes.length - 2]; if (m && A.ground && A.mode !== 'gone' && !this.d.sky && Math.abs(x - A.x) < 15 && y < A.y + A.r + 2 && y > A.y - 46 && Math.abs(y - m.y) < Math.abs(x - m.x) * 1.5) { A.y = Math.min(A.y, y - A.r - ICE - 1); A.vy = 0; }
    this.d.lines?.forEach((q, i) => { if (this.frozen[i]) return; for (const s of this.segs) if (s.roof === 100 + i) { const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, x, y); if (Math.hypot(cx - x, cy - y) < 24) { this.frozen[i] = true; for (const z of this.segs) if (z.roof === 100 + i) z.mat = 'board'; this.say('freeze', (q.ax + q.bx) / 2, (q.ay + q.by) / 2, i); return; } } });
    this.low = Math.min(this.low, this.magic);
  }
  end(): void {
    const l = this.live; if (!l) return; this.live = null; const n = l.nodes;
    if (n.length < 2) { this.strokes.splice(this.strokes.indexOf(l), 1); this.dead.push(...n); this.ver++; return; }
    const e = n[n.length - 1], p = this.near(e.x, e.y, 40); if (p && Math.hypot(p[0] - n[0].x, p[1] - n[0].y) > 20) { const dx = p[0] - e.x, dy = p[1] - e.y, m = Math.min(5, n.length - 1); for (let i = 0; i < m; i++) { const q = n[n.length - 1 - i], k = 1 - i / m; q.x += dx * k; q.y += dy * k; } }
    this.weld(l); this.low = Math.min(this.low, this.magic); this.say('set', e.x, e.y, n.length); this.ver++;
  }
  /** freeze to whatever it touches; what hangs in the air falls */
  private weld(l: Stroke, resting = false): void {
    l.ties = []; l.nodes.forEach((n) => { if (!(this.d.water && n.y === this.d.water.y && n.root)) n.root = false; for (const s of this.segs) if (s.on && s.mat !== 'cloth') { const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, n.x, n.y); if (Math.hypot(cx - n.x, cy - n.y) < ICE + (resting ? 5 : 4)) { n.root = true; break; } } });
    for (const o of this.strokes) if (o !== l && o.state === 'set') for (const a of l.nodes) for (const b of o.nodes) if (Math.hypot(a.x - b.x, a.y - b.y) < ICE * 2 + 2) { l.ties.push({ a, b }); break; }
    this.taper(l); l.state = 'set'; l.age = 0; this.support();
  }
  private taper(l: Stroke): void { const n = l.nodes, m = n.length; n.forEach((q, i) => { q.r = ICE * Math.min(1, (i + 0.4) / 3, (m - 1 - i + 0.4) / 3); }); }
  private support(): void {
    const ok = new Set<Stroke>(), own = new Map<Node, Stroke>(); for (const s of this.strokes) for (const n of s.nodes) own.set(n, s);
    for (const s of this.strokes) if (s.state === 'set') { s.ties = s.ties.filter((t) => t.a.hp > 0 && t.b.hp > 0 && own.get(t.b)?.state === 'set'); if (s.k === 'aurora' || s.nodes.some((n) => n.root)) ok.add(s); }
    for (let ch = true; ch;) { ch = false; for (const s of this.strokes) if (s.state === 'set') for (const t of s.ties) { const o = own.get(t.b); if (!o || o === s) continue; if (ok.has(o) !== ok.has(s)) { ok.add(o); ok.add(s); ch = true; } } }
    for (const s of this.strokes) if (s.state === 'set' && !ok.has(s)) { s.state = 'fall'; s.vx = 0; s.vy = 20; s.w = 0; s.rest = 0; s.age = 0; s.nodes.forEach((n) => { n.stress = 0; }); }
    this.ver++;
  }
  private kill(s: Stroke, i: number): void { // one node goes: the chain falls into two
    const at = this.strokes.indexOf(s); if (at < 0) return; const n = s.nodes[i]; n.hp = 0; this.dead.push(n); const A = s.nodes.slice(0, i), B = s.nodes.slice(i + 1), mk = (q: Node[]): Stroke => ({ ...s, id: uid++, nodes: q, ties: s.ties.filter((t) => q.includes(t.a)) });
    for (const q of [A, B]) if (q.length === 1) { q[0].hp = 0; this.dead.push(q[0]); } const parts = [A, B].filter((q) => q.length > 1).map(mk); this.strokes.splice(at, 1, ...parts); for (const q of parts) this.taper(q); if (this.live === s) this.live = null; this.ver++;
  }
  /** a tap on ice: it melts and the magic comes home */
  melt(x: number, y: number): boolean { let b = 34, o: Stroke | null = null; for (const s of this.strokes) if (s !== this.live) for (const n of s.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < b) { b = d; o = s; } } if (!o) return false; this.drop(o); this.say('melt', x, y); return true; }
  private drop(s: Stroke): void { for (const n of s.nodes) { n.hp = 0; this.dead.push(n); } const i = this.strokes.indexOf(s); if (i >= 0) this.strokes.splice(i, 1); this.support(); }
  turn(): void { const a = this.a; if (a.mode === 'gone' || a.mode === 'happy') return; a.dir = a.head = -a.dir as 1 | -1; this.uturn = 1; a.ver = -1; a.tries = 0; if (a.mode === 'edge' || a.mode === 'blocked') a.mode = 'walk'; }
  /** everything melts, she is back on the last roof */
  reset(): void { for (const s of [...this.strokes]) if (s !== this.live) this.drop(s); if (!this.live) this.low = this.magic; /* starting over is a clean slate for the thrifty medal */ if (!this.done) this.whirl(); }
  whirl(): void { const a = this.a; if (a.mode === 'gone' || this.done) return; a.mode = 'gone'; a.wait = 1.15; this.say('fall'); }

  // ───────────── time ─────────────
  tick(dt = STEP): void {
    this.t += dt; const d = this.d;
    for (const s of [...this.strokes]) {
      s.age += dt; if (s.state === 'fall') this.fall(s, dt); for (const n of s.nodes) n.age += dt;
      if (s.k === 'aurora' && s.state === 'set' && s.age > 13) { this.say('melt', s.nodes[0].x, s.nodes[0].y, 1); this.drop(s); continue; }
      const old = this.mood === 'thaw' && s.state === 'set' && s.age > 26;
      if (s.state !== 'fall' && s.k !== 'aurora') for (let i = s.nodes.length - 1; i >= 0; i--) { const n = s.nodes[i]; let q = old ? 0.12 + ((n.id * 7) % 10) * 0.02 : 0; for (const h of d.heat ?? []) { const D = Math.hypot(n.x - h.x, n.y - h.y); if (D < h.r) q = Math.max(q, (0.1 + 0.3 * (1 - D / h.r)) * (s.k === 'fluff' ? 1.5 : 1) * (this.mood === 'frost' ? 0.45 : 1)); } n.hot = q; if (q > 0) { n.hp -= q * dt * (n.fat ? 0.6 : 1); if (n.hp <= 0) { this.say('break', n.x, n.y, 0); this.kill(s, i); this.support(); break; } } }
    }
    this.weather(); this.things(dt);
    if (this.a.mode === 'gone') { const a = this.a; a.wait -= dt; if (a.wait <= 0) { Object.assign(a, { x: this.safe.x, y: this.safe.y - 90, vx: 0, vy: 0, mode: 'air', on: null, node: null, tries: 0, ver: -1, air: 0, ang: 0 }); this.fallV = 0; a.dir = a.head = this.want(this.safe.roof); this.uturn = 0; this.tilt = this.tiltV = 0; this.say('back'); if (this.ball && !this.ballHome) this.giveBall(); } }
    else this.walk(dt);
    if (this.ball && !this.ballHome) this.roll(this.ball, dt, 0.05); if (this.rev && !this.revHome) this.revel(dt);
  }
  private weather(): void {
    const w = this.d.wind ?? (this.mood === 'windy' ? { dir: (Math.floor(this.t / 9) % 2 ? 1 : -1) as 1 | -1, on: 2, off: 7, f: 230 } : null); if (!w) return; const p = this.t % (w.on + w.off), on = p > w.off, k = on ? Math.min(1, (p - w.off) * 2.4, (w.on + w.off - p) * 2.4) : 0; this.gust = w.dir * w.f * k; if (on !== this.gustOn) { this.gustOn = on; if (on) this.say('gust', 360, 300, w.dir); }
  }
  /** ice standing up-wind of her keeps the gust off */
  sheltered(x: number, y: number): boolean { if (!this.gust) return false; const g = Math.sign(this.gust); return this.strokes.some((s) => s.state !== 'live' && s.nodes.some((n) => { const q = (x - n.x) * g; return q > 6 && q < 170 && n.y < y - 14 && n.y > y - 80; })); }
  private noise(x: number, y: number, v: number): void { const c = this.d.cat; if (!c || this.cat.awake) return; const cy = roofY(this.d.roofs[c.roof], c.x), D = Math.hypot(x - c.x, y - cy); if (D < v) this.cat.alert += 0.35 + 0.75 * (1 - D / v); }
  private things(dt: number): void {
    const d = this.d, a = this.a, c = d.cat;
    if (c && !this.cat.awake) {
      const cy = roofY(d.roofs[c.roof], c.x), D = Math.hypot(a.x - c.x, a.y - cy); if (D < 118 && a.mode !== 'gone' && a.ground && a.ground !== 'fluff' && Math.abs(a.vx) > 20) this.cat.alert += dt * (1.35 - D / 118) * 0.95; else this.cat.alert = Math.max(0, this.cat.alert - dt * 0.16);
      if (this.cat.alert > 0.45 && !this.cat.eye) { this.cat.eye = true; this.say('catEye', c.x, cy); } if (this.cat.alert < 0.2) this.cat.eye = false; if (this.cat.alert >= 1) { this.cat.awake = true; this.say('catWake', c.x, cy); }
    }
    const b = d.bell; if (b) { const hit = (x: number, y: number, v: number) => Math.hypot(x - b.x, y - b.y) < 40 && v > 40; if (this.t > this.home.on && (hit(a.x, a.y - 40, Math.hypot(a.vx, a.vy)) || hit(a.x, a.y, Math.hypot(a.vx, a.vy)) || (this.ball && hit(this.ball.x, this.ball.y, 99)) || this.strokes.some((s) => s.state === 'fall' && s.nodes.some((n) => hit(n.x, n.y, Math.hypot(s.vx, s.vy)))) || (this.live && this.live.nodes.length > 1 && hit(this.live.nodes[this.live.nodes.length - 1].x, this.live.nodes[this.live.nodes.length - 1].y, 99)))) { this.home.on = this.t + 1.4; this.bells++; this.say('bell', b.x, b.y); this.noise(b.x, b.y, 460); if (this.ledge === 0 && d.ledge) { this.ledge = 1; this.ledgeT = 0.5; } } }
    if (d.ledge) { const l = d.ledge; if (this.ledge === 0 && ((a.roof === 90 && a.ground) || this.strokes.some((s) => s.state === 'fall' && s.nodes.some((n) => n.x > l.x0 && n.x < l.x1 && Math.abs(n.y - l.y) < 18)))) { this.ledge = 1; this.ledgeT = 0.75; this.say('ledge', (l.x0 + l.x1) / 2, l.y); } if (this.ledge === 1 && (this.ledgeT -= dt) <= 0) { this.ledge = 2; for (const s of this.segs) { if (s.roof === 90) s.on = false; if (s.roof === 91) s.on = true; } this.say('pile', (l.pile.x0 + l.pile.x1) / 2, l.pile.y); this.noise((l.x0 + l.x1) / 2, l.y, 260); for (const s of this.strokes) if (s.state === 'set') s.nodes.forEach((n) => { if (n.root && Math.abs(n.y - l.y) < 16 && n.x > l.x0 - 8 && n.x < l.x1 + 8) n.root = this.segs.some((q) => q.on && q.mat !== 'cloth' && dist(q, n.x, n.y) < ICE + 5); }); this.support(); } }
    const near = (p: [number, number] | undefined, R: number) => !!p && [a, this.ball].some((q) => q && (q !== a || a.mode !== 'gone') && (Math.hypot(q.x - p[0], q.y - p[1]) < R || Math.hypot(q.x - p[0], q.y - 34 - p[1]) < R));
    if (!this.star && near(d.star, 44)) { this.star = true; this.say('star', d.star![0], d.star![1]); } if (!this.secret && near(d.secret, 46)) { this.secret = true; this.say('secret', d.secret![0], d.secret![1]); }
  }
  open(): boolean { return !this.d.bell?.opens || this.bells > 0; }

  // ───────────── Snegurochka ─────────────
  /** highest surface under x between two heights */
  private under(x: number, y0: number, y1: number, thin = false): number | null { let b: number | null = null; const see = (ax: number, ay: number, bx: number, by: number, up: number) => { if ((x < ax && x < bx) || (x > ax && x > bx) || Math.abs(bx - ax) < 0.5) return; const y = ay + ((by - ay) * (x - ax)) / (bx - ax) - up; if (y >= y0 && y <= y1 && (b === null || y < b)) b = y; };
    for (const s of this.segs) if (s.on && s.mat !== 'wall' && s.mat !== 'cloth') see(s.ax, s.ay, s.bx, s.by, 0); for (const s of this.strokes) if (s.state !== 'fall') for (let i = 1; i < s.nodes.length; i++) see(s.nodes[i - 1].x, s.nodes[i - 1].y, s.nodes[i].x, s.nodes[i].y, thin ? 0 : Math.min(s.nodes[i - 1].r, s.nodes[i].r)); return b; }
  private touch(q: Actor, dt: number): { hit: number } {
    let hit = 0;
    for (let it = 0; it < 4; it++) {
      let pen = 0.01, nx = 0, ny = 0, mat: Mat = 'roof', st: Stroke | null = null, nd: Node | null = null, tx = 0, ty = 0;
      for (const s of this.segs) { if (!s.on) continue; if (Math.max(s.ax, s.bx) < q.x - 40 || Math.min(s.ax, s.bx) > q.x + 40) continue; const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, q.x, q.y), dx = q.x - cx, dy = q.y - cy, D = Math.hypot(dx, dy); if (q.r - D > pen && D > 0.001) { pen = q.r - D; nx = dx / D; ny = dy / D; mat = s.mat; st = null; } }
      for (const s of this.strokes) { if ((s === this.live && s.nodes.length < 3) || (s === this.ghost && q === this.a)) continue; for (let i = 1; i < s.nodes.length; i++) { const a = s.nodes[i - 1], b = s.nodes[i]; if (Math.abs(a.x - q.x) > 48 || Math.abs(a.y - q.y) > 48) continue; const [cx, cy, t] = closest(a.x, a.y, b.x, b.y, q.x, q.y), R = q.r + a.r + (b.r - a.r) * t, dx = q.x - cx, dy = q.y - cy, D = Math.hypot(dx, dy); if (R - D > pen && D > 0.001) { pen = R - D; nx = dx / D; ny = dy / D; mat = s.k; st = s; nd = t < 0.5 ? a : b; tx = b.x - a.x; ty = b.y - a.y; } } }
      if (!nx && !ny) break; const m = Math.min(pen, 5); q.x += nx * m; q.y += ny * m;
      const mv = st && st.state === 'fall' ? pointV(st, q.x, q.y) : [0, 0], vn = (q.vx - mv[0]) * nx + (q.vy - mv[1]) * ny;
      if (vn < 0) { hit = Math.max(hit, -vn); let out = 0; if (mat === 'cloth') out = ny < -0.5 ? clamp(-vn * 0.93, 300, 860) : 0; else if (mat === 'ring' && ny < 0.3) out = clamp(-vn * 1.1, 470, 880); q.vx += nx * (out - vn); q.vy += ny * (out - vn); if (out && st && nd && (st.nodes.indexOf(nd) < 3 || st.nodes.indexOf(nd) > st.nodes.length - 4) && q.vx * q.dir < 60) q.vx = q.dir * 90; if (out) { q.spring = mat === 'ring'; this.say('bounce', q.x, q.y, st ? st.nodes.indexOf(nd!) : 0); q.air = 0; } }
      if (mat === 'aurora' && st) { const L = Math.hypot(tx, ty) || 1, vt = (q.vx * tx + q.vy * ty) / L, nv = vt + clamp(225 - vt, -1500 * dt, 1500 * dt), n2 = q.vx * nx + q.vy * ny; q.vx = (tx / L) * nv + nx * Math.min(n2, 0); q.vy = (ty / L) * nv + ny * Math.min(n2, 0); q.vy -= GRAV * dt; q.vx -= nx * 60 * dt; q.vy -= ny * 60 * dt; }
    }
    this.sense(q);
    return { hit };
  }
  /** what is under her feet: everything within a hair's breadth is felt, and what she leans on ahead wins */
  private sense(q: Actor): void {
    q.ground = null; q.on = null; q.node = null; let up = 0.15; const S = q.r + 2.5, see = (cx: number, cy: number, R: number, mat: Mat, roof: number, st: Stroke | null, nd: Node | null) => { const dx = q.x - cx, dy = q.y - cy, D = Math.hypot(dx, dy); if (D >= R || D < 0.001) return; const nx = dx / D, ny = dy / D; if (-ny < 0.15 && mat !== 'aurora' && !(st && Math.hypot(q.vx, q.vy) > 260)) return; const v = mat === 'aurora' ? 9 : mat === 'ring' ? 1 - ny : 0.2 - ny + (q.mode === 'walk' && nx * q.dir < -0.05 ? 0.6 : 0); if (v <= up) return; up = v; q.nx = nx; q.ny = ny; q.ground = mat; q.on = st; q.node = nd; q.roof = st ? -1 : roof; };
    for (const s of this.segs) if (s.on && s.mat !== 'wall' && Math.max(s.ax, s.bx) > q.x - 40 && Math.min(s.ax, s.bx) < q.x + 40) { const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, q.x, q.y); see(cx, cy, S, s.mat, s.roof, null, null); }
    for (const s of this.strokes) { if ((s === this.live && s.nodes.length < 3) || (s === this.ghost && q === this.a)) continue; for (let i = 1; i < s.nodes.length; i++) { const a = s.nodes[i - 1], b = s.nodes[i]; if (Math.abs(a.x - q.x) > 48 || Math.abs(a.y - q.y) > 48) continue; const [cx, cy, t] = closest(a.x, a.y, b.x, b.y, q.x, q.y); see(cx, cy, S + a.r + (b.r - a.r) * t, s.k, -1, s, t < 0.5 ? a : b); } }
  }
  /** she stands under a bridge that begins behind her: she hops up through it, or walks back to its foot */
  private ghost: Stroke | null = null; private ghostT = 0; private back: number | null = null; private boardV = -1;
  private topOf(s: Stroke, x: number): number | null { let b: number | null = null; for (let i = 1; i < s.nodes.length; i++) { const p = s.nodes[i - 1], q = s.nodes[i]; if ((x < p.x && x < q.x) || (x > p.x && x > q.x) || Math.abs(q.x - p.x) < 0.5) continue; const y = p.y + ((q.y - p.y) * (x - p.x)) / (q.x - p.x) - Math.min(p.r, q.r); if (b === null || y < b) b = y; } return b; }
  private board(a: Actor): boolean {
    if (this.boardV === this.ver || this.live || this.d.sky || a.roof < 0) return false; this.boardV = this.ver; const feet = a.y + a.r;
    for (const s of this.strokes) { if (s.state !== 'set' || (s.id === a.from && a.from >= 0) || !s.nodes.some((n) => (n.x - a.x) * a.head > 40)) continue; const top = this.topOf(s, a.x); if (top === null || feet - top < 12) continue; const h = feet - top;
      if (h < 118) { this.ghost = s; this.ghostT = 1.3; a.vy = -Math.sqrt(2 * GRAV * (h + 26)); a.vx = a.head * 14; a.dir = a.head; a.mode = 'air'; a.air = 0.05; this.say('hop'); return true; }
      const foot = s.nodes.filter((n) => Math.abs(n.y - feet) < 26 && (a.x - n.x) * a.head > 0).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0]; if (foot) { this.back = foot.x - a.head * 26; return true; } }
    return false;
  }
  private walk(dt: number): void {
    const a = this.a, d = this.d;
    if (this.ghost) { const top = this.topOf(this.ghost, a.x); if ((this.ghostT -= dt) < 0 || top === null || (a.vy > 0 && a.y + a.r <= top + 5) || !this.strokes.includes(this.ghost)) this.ghost = null; }
    if (this.back !== null) { const R = d.roofs[a.roof], D = this.back - a.x; if (!R || a.mode === 'gone' || Math.abs(D) < 4 || this.back < R.x0 + 6 || this.back > R.x1 - 6) { this.back = null; a.dir = a.head; a.mode = 'walk'; a.ver = this.ver; } else { a.mode = 'walk'; a.dir = Math.sign(D) as 1 | -1; a.vx = a.dir * WALK; a.vy = 0; a.x += a.vx * dt; a.y = roofY(R, a.x) - a.r; if ((this.stepT += WALK * dt) > 30) { this.stepT = 0; this.say('step', a.x, a.y + a.r); } return; } } if (a.mode === 'happy') { a.vx *= 0.9; a.vy += GRAV * dt; a.y += a.vy * dt; this.touch(a, dt); return; }
    if (a.mode === 'restack') { a.wait -= dt; if (a.wait <= 0) a.mode = 'walk'; }
    const lightK = this.gift === 'light' ? (a.vy > 0 ? 0.3 : 0.62) : 1, wind = this.gust && !this.sheltered(a.x, a.y) ? this.gust * (this.gift === 'light' ? 1.7 : this.gift === 'heavy' ? 0.5 : 1) : 0, wasAir = a.mode === 'air', v0 = a.vx, vy0 = a.vy;
    a.vy += GRAV * lightK * dt; if (!a.ground) a.vx += wind * (this.gift === 'light' ? 0.5 : 1.1) * dt; if (this.gift === 'light' && !a.ground) { a.vy = Math.min(a.vy, 330); a.vx = clamp(a.vx, -270, 270); }
    const sp = Math.hypot(a.vx, a.vy); if (sp > 820) { a.vx *= 820 / sp; a.vy *= 820 / sp; } a.x += a.vx * dt; a.y += a.vy * dt; if (a.vy > 60) this.fallV = a.vy; const { hit } = this.touch(a, dt);
    if (a.x < 8) { a.x = 8; a.vx = Math.max(0, a.vx); if (d.sky) a.dir = 1; } if (a.x > 712) { a.x = 712; a.vx = Math.min(0, a.vx); if (d.sky) a.dir = -1; }
    if (a.y > FLOOR || (d.water && a.y > d.water.y + 26 && a.x > d.water.x0 && a.x < d.water.x1)) { this.falls++; if (d.water && a.y < FLOOR) this.say('water', a.x, d.water.y, 1); this.whirl(); return; }
    if (!a.ground) { a.air += dt; if (a.air > 0.09) a.mode = 'air'; if (a.spring && Math.abs(a.vx) < 135) a.vx += (a.head * 135 - a.vx) * 6 * dt; if (a.air > 0.15 && a.vy > -160 && this.wallAhead(a)) { const F = a.y + a.r, top = this.under(a.x + a.dir * 26, F - 46, F + 2); if (top !== null) { a.vy = -Math.sqrt(2 * GRAV * (F - top + 16)); a.vx = a.dir * 120; a.spring = true; a.air = 0.1; this.say('hop', a.x, a.y, 4); } } /* a hand on the ledge, and up */ a.spin = a.air > 0.5 && Math.abs(a.vx) > 330 ? a.spin + dt : 0; this.wobble(dt, (a.vx - v0) / dt, 0); return; }
    if (wasAir && a.air > 0.09) { if (hit > 190) { this.say('land', a.x, a.y + 15, hit); this.noise(a.x, a.y, hit > 330 && a.ground !== 'fluff' ? 190 : a.ground === 'fluff' ? 0 : 90); } this.uturn = this.uturn && a.roof < 0 ? 1 : 0; }
    if (a.air > 0.1 && a.ground !== 'ring') a.spring = false; if (a.ground !== 'ring') this.fallV = 0; a.air = 0; const f = FEEL[a.ground], tx = -a.ny, ty = a.nx, vt = a.vx * tx + a.vy * ty, slope = Math.atan2(ty, tx) * DEG; /* + = down to the right */ a.ang = slope;
    if (a.ground === 'aurora') { a.mode = 'slide'; a.dir = a.vx > 12 ? 1 : a.vx < -12 ? -1 : a.dir; this.wobble(dt, 0, 0); return; }
    if (a.ground === 'cloth') { a.mode = 'air'; if (Math.abs(a.vx) < 120) a.vx += a.dir * 200 * dt; return; } if (a.ground === 'ring' && a.ny < -0.5) { const up = clamp(Math.max(hit, this.fallV) * 1.12, 480, 880); if (a.vy > -up + 60) { if (a.vy > -100) this.say('bounce', a.x, a.y, a.on ? a.on.nodes.indexOf(a.node!) : 0); a.vy = -up; a.spring = true; } } if (a.ground === 'ring' && a.vy < -100) { a.mode = 'air'; if (Math.abs(a.vx) < 135) a.vx += (a.dir * 135 - a.vx) * 0.5; return; }
    if (a.roof >= 0 && a.roof < 90 && a.mode !== 'slide' && a.ground === 'roof') { if (this.safe.roof !== a.roof && Math.abs(slope) < 40) this.uturn = 0; if (Math.abs(slope) < 30) this.safe = { x: a.x, y: a.y, roof: a.roof }; }
    if (a.roof >= 0 && a.roof < 90 && !this.uturn && a.mode !== 'slide') a.dir = a.head = this.want(a.roof);
    if (a.on) { // she will not walk back the way she came: not without being told to
      if (a.on.id === a.from && a.mode === 'walk' && !this.uturn && this.d.roofs[this.safe.roof].dir === a.head && !d.sky) { a.mode = 'edge'; a.ver = this.ver; a.vx = 0; this.say('edge'); }
      a.last = a.on.id;
    }
    // the window
    if (this.gift !== 'ball' && !d.sky && a.roof === d.goal.roof && Math.abs(a.x - d.goal.x) < 16 && this.open()) { this.finish(); return; }
    this.load(a, dt);
    // sliding: she sits down and lets go
    const down = slope * Math.sign(a.vx || a.dir), steep = Math.abs(slope);
    if (a.mode === 'air') a.mode = Math.abs(vt) > 150 || steep > f.slide ? 'slide' : 'walk';
    if (a.mode === 'slide' && this.stuckT <= 0) {
      const mu = f.mu * (this.gift === 'heavy' ? 0.7 : 1), fr = mu * GRAV * Math.abs(a.ny) * dt, nv = Math.abs(vt) <= fr ? 0 : vt - Math.sign(vt) * fr; a.vx += tx * (nv - vt); a.vy += ty * (nv - vt); a.vx += wind * 0.35 * dt; if (Math.abs(a.vx) > 25) a.dir = a.vx > 0 ? 1 : -1;
      if (a.ny > 0.5) this.say('loop'); a.wait = Math.abs(nv) < 40 ? a.wait + dt : 0; if ((Math.abs(nv) < 105 && steep < f.slide) || a.wait > 0.3) { a.wait = 0; a.mode = 'walk'; if (!d.sky) a.dir = a.head; if (Math.abs(a.x - a.reach) > 90) a.tries = 0; a.reach = a.x; }
      this.wobble(dt, (a.vx - v0) / dt, slope, Math.abs(a.vy - vy0) > 200 ? hit : 0); return;
    }
    const feet = a.y + a.r, here = this.under(a.x, feet - 16, feet + 26, true), next = this.under(a.x + a.dir * 24, feet - 62, feet + 66, true), up = here !== null && next !== null ? Math.atan2(here - next, 24) * DEG : -slope * a.dir; // how steep it is ahead: measured on the shape, not on one crystal
    // wedged between two pieces of ice: she lifts her hem and steps over
    if (this.stuckT > 0) this.stuckT -= dt; else if ((this.stillT += dt) > 0.3) { if (Math.abs(a.x - this.stillX) < 7 && next !== null && (a.mode as Mode) !== 'air' && a.mode !== 'edge' && a.mode !== 'blocked' && a.mode !== 'restack') this.stuckT = 0.3; this.stillT = 0; this.stillX = a.x; }
    if (this.stuckT > 0 && next !== null && here !== null && here - next < 24 * Math.tan((f.climb + 6) / DEG)) { a.mode = 'walk'; a.vx = a.vy = 0; a.x += a.dir * WALK * dt; a.y -= Math.max(0, here - next) / 24 * WALK * dt + 0.5; return; }
    if (up > f.climb && a.mode === 'walk') { // a mere step? hop onto it
      const t1 = this.under(a.x + a.dir * 30, feet - 52, feet - 6), t2 = this.under(a.x + a.dir * 50, feet - 58, feet - 6); if (t1 !== null && t2 !== null && Math.abs(t1 - t2) < 13) { a.vy = -Math.sqrt(2 * GRAV * (feet - t1 + 20)); a.vx = a.dir * 125; a.mode = 'air'; a.air = 0.05; a.spring = true; this.say('hop'); return; }
    }
    if (up > f.climb || (steep > f.slide && down > 0 && up < 0) || up < -f.slide) {
      if (up > f.climb) { // too steep or too slippery: a few brave tries, then she waits for a better idea (and says so)
        if (a.ver !== this.ver) { a.ver = this.ver; a.tries = 0; } if (++a.tries > 3) { a.mode = 'blocked'; this.say('slip'); return; }
      } a.mode = 'slide'; if (up < -f.slide) { a.vx += tx * a.dir * 60; a.vy += ty * a.dir * 60; } this.say('slide'); return;
    }
    if (a.mode === 'edge' && this.gift === 'light' && this.gust * a.dir > 200) { a.vy = -430; a.vx = a.dir * 170; a.mode = 'air'; a.air = 0.1; this.say('hop', a.x, a.y, 3); return; } // the balloons and a fair wind: she simply flies
    if (a.mode === 'edge' || a.mode === 'blocked') { if (this.board(a)) return; a.vx *= 0.7; a.vy = Math.min(a.vy, 0); this.hold(a, tx, ty, dt, 0); if (a.ver !== this.ver) { a.ver = this.ver; a.mode = 'walk'; } this.wobble(dt, 0, slope); return; }
    if (a.mode === 'restack') { this.hold(a, tx, ty, dt, 0); return; }
    const atGoal = a.roof === d.goal.roof && !d.sky && Math.abs(a.x - d.goal.x) < 16;
    if (atGoal) { this.hold(a, tx, ty, dt, 0); return; }
    if (this.gift === 'ball' && this.ball && !this.ballHome && !this.uturn) { const q = this.ball, D = (q.x - a.x) * a.dir; if (D < -40 && a.roof >= 0) a.dir = -a.dir as 1 | -1; }
    // look ahead
    const wall = up < f.climb && next !== null ? false : this.wallAhead(a), g = this.under(a.x + a.dir * 20, feet - 44, feet + 66), far = this.gift === 'light' ? 168 : 88;
    if (wall) { const top = this.under(a.x + a.dir * 30, feet - 62, feet - 4); if (top !== null) { a.vy = -Math.sqrt(2 * GRAV * (feet - top + 22)); a.vx = a.dir * 120; a.mode = 'air'; a.air = 0.05; a.spring = true; this.say('hop'); return; } a.mode = d.sky || a.ground === 'ring' ? 'walk' : 'blocked'; if (d.sky) a.dir = -a.dir as 1 | -1; a.ver = this.ver; this.say('blocked'); return; }
    if (g === null && this.gift !== 'ball') {
      for (let x = 34; x <= far; x += 9) { const y = this.under(a.x + a.dir * x, feet - 46, feet + 74); if (y !== null) { const T = 0.36 + x / 420, G = GRAV * (this.gift === 'light' ? 0.5 : 1); a.vx = (a.dir * (x + 10)) / T; a.vy = (y - feet) / T - 0.5 * G * T; a.mode = 'air'; a.air = 0.05; a.spring = true; this.say('hop'); return; } }
      const low = this.under(a.x + a.dir * 24, feet, feet + (this.gift === 'light' ? 330 : 165)); if (low === null) { a.mode = 'edge'; a.vx = 0; a.ver = this.ver; if (d.sky) { a.dir = -a.dir as 1 | -1; a.mode = 'walk'; } else this.say('edge'); return; }
    } else if (g === null) { const low = this.under(a.x + a.dir * 24, feet, feet + 165); if (low === null) { a.mode = 'edge'; a.ver = this.ver; a.vx = 0; this.say('edge'); return; } }
    if (this.gift === 'kitten' && (this.mew -= dt) < 0 && g !== null) { this.mew = 2.6 + this.rand() * 2.6; a.vy = -300; a.vx = a.dir * 125; a.mode = 'air'; this.say('hop', a.x, a.y, 1); return; }
    const k = (this.gift === 'heavy' ? 0.82 : 1) * (up > 10 ? 1 - up / 130 : 1), push = a.ground === 'fluff' ? 0 : clamp(wind / 420, -1, 1); this.hold(a, tx, ty, dt, a.dir * WALK * k + push * (Math.sign(push) === a.dir ? 60 : 118));
    if ((this.stepT += Math.abs(a.vx) * dt) > 30) { this.stepT = 0; this.say('step', a.x, feet); } this.wobble(dt, (a.vx - v0) / dt, slope);
  }
  private hold(a: Actor, tx: number, ty: number, dt: number, v: number): void { const vt = a.vx * tx + a.vy * ty, n = vt + clamp(v - vt, -1100 * dt, 1100 * dt); a.vx += tx * (n - vt); a.vy += ty * (n - vt); if (Math.abs(ty) > 0.02) { a.vx -= ty * tx * GRAV * dt; a.vy -= ty * ty * GRAV * dt; } }
  private wallAhead(a: Actor): boolean { const X = a.x + a.dir * (a.r + 3); for (const s of this.segs) if (s.on && s.mat === 'wall') { const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, X, a.y - 4); if (Math.hypot(cx - X, cy - a.y + 4) < 5) return true; } for (const s of this.strokes) for (let i = 1; i < s.nodes.length; i++) { const p = s.nodes[i - 1], q = s.nodes[i]; if (Math.abs(q.x - p.x) > Math.abs(q.y - p.y) * 0.55) continue; const [cx, cy] = closest(p.x, p.y, q.x, q.y, X + a.dir * 4, a.y - 4); if (Math.hypot(cx - X - a.dir * 4, cy - a.y + 4) < 8 && cy < a.y + 6) return true; } return false; }
  /** ice carries her weight: arches are strong, long flat beams and one-armed ones are not */
  private load(a: Actor, dt: number): void {
    const s = a.on, n = a.node; if (!s || !n || s.state !== 'set' || s.k === 'aurora') return; const N = s.nodes, i = N.indexOf(n), held = (q: Node) => q.root || s.ties.some((t) => t.a === q) || this.strokes.some((o) => o !== s && o.ties.some((t) => t.b === q)); let L = i, R = i; while (L > 0 && !held(N[L])) L--; while (R < N.length - 1 && !held(N[R])) R++;
    const hl = held(N[L]), hr = held(N[R]), k = (this.gift === 'heavy' ? 0.72 : 1) * (s.k === 'fluff' ? 0.9 : 1) * (this.mood === 'frost' ? 1.4 : 1); let over = 0, at = i;
    if (hl && hr) { const span = Math.hypot(N[R].x - N[L].x, N[R].y - N[L].y); let rise = 0; for (let j = L; j <= R; j++) { const t = (j - L) / Math.max(1, R - L), y = N[L].y + (N[R].y - N[L].y) * t; rise = Math.max(rise, y - N[j].y); } over = span / ((300 + rise * 4.2) * k) - 1; } else if (hl || hr) { const arm = Math.abs(i - (hl ? L : R)) * GAP; over = arm / (165 * k) - 1; at = hl ? Math.min(L + 2, i) : Math.max(R - 2, i); } else return;
    for (const q of N) if (q !== n && q.stress > 0) q.stress = Math.max(0, q.stress - dt * 0.05); if (over <= 0) return; const q = N[at]; q.stress += dt * Math.min(1.1, 0.25 + over * 1.6); if ((this.creakT -= dt) < 0) { this.creakT = 0.38; this.say('creak', q.x, q.y, q.stress); } if (q.stress >= 1) { this.say('break', q.x, q.y, 1); this.noise(q.x, q.y, 230); this.kill(s, at); this.support(); }
  }
  /** the tall tower of boxes sways with every push */
  private wobble(dt: number, ax: number, slope: number, hit = 0): void { if (this.gift !== 'tower' || this.done) return; const a = this.a; this.tiltV += (-46 * this.tilt - 4.6 * this.tiltV - clamp(ax, -900, 900) * 0.011 + (slope / DEG) * 17) * dt; if (hit > 260) this.tiltV += a.dir * 1.6; this.tilt += this.tiltV * dt; if (a.air > 0.4) this.tiltV += a.dir * dt * 7; if (Math.abs(this.tilt) > 0.62 && a.mode !== 'gone') { this.falls++; this.say('topple'); a.mode = 'gone'; this.back = null; a.wait = 1.6; this.tilt = this.tiltV = 0; } }
  private finish(): void { const a = this.a; this.done = true; a.mode = 'happy'; a.vx = 0; this.end(); this.say('deliver', this.d.goal.x, a.y); }

  // ───────────── rolling things ─────────────
  private giveBall(): void { const b = this.ball!; Object.assign(b, { x: this.safe.x + this.want(this.safe.roof) * 34, y: this.safe.y - 30, vx: 0, vy: 0 }); this.ballStill = 0; }
  private roll(b: Actor, dt: number, mu: number): void {
    const a = this.a, d = this.d; b.vy += GRAV * dt; b.vx += (this.gust && !this.sheltered(b.x, b.y) ? this.gust * 0.5 : 0) * dt; const sp = Math.hypot(b.vx, b.vy); if (sp > 860) { b.vx *= 860 / sp; b.vy *= 860 / sp; } b.x += b.vx * dt; b.y += b.vy * dt; this.touch(b, dt); b.x = clamp(b.x, 10, 710); b.ang += (b.vx / b.r) * dt;
    if (b.ground) { const m = b.ground === 'fluff' ? 0.6 : b.ground === 'roof' ? 0.13 : mu * 0.3, fr = m * GRAV * dt; b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), fr); this.load(b, dt * 0.5);
      if (Math.abs(b.vx) < 170 && b.ground === 'roof') { const dir = Math.sign(b.vx || a.dir); if (this.under(b.x + dir * 20, b.y - 20, b.y + 90) === null && this.under(b.x, b.y, b.y + 30) !== null) b.vx = 0; } }
    const D = (b.x - a.x) * a.dir; if (a.mode === 'walk' && a.roof >= 0 && a.dir === a.head && D < 0 && D > -42 && Math.abs(b.vx) < 60 && b.ground) { b.vy = -330; b.vx = a.dir * 260; this.say('hop', b.x, b.y, 2); } if (a.mode === 'walk' && D > 0 && D < 34 && Math.abs(b.y - a.y) < 26) { const free = this.under(b.x + a.dir * 20, b.y - 24, b.y + 90) !== null; if (free) b.vx = a.dir * Math.max(Math.abs(b.vx), 128); }
    const [gx, gy] = this.goalAt(); if (!this.done && Math.abs(b.x - gx) < 34 && b.y < gy + 10 && b.y > gy - 74 && this.open()) { this.ballHome = true; this.say('ballHome', gx, gy); this.finish(); a.mode = 'happy'; return; }
    this.ballStill = Math.abs(b.vx) + Math.abs(b.vy) < 14 && Math.abs(D) > 60 ? this.ballStill + dt : 0;
    if (b.y > FLOOR || this.ballStill > 3.4 || (d.water && b.y > d.water.y + 22 && b.x > d.water.x0 && b.x < d.water.x1)) { this.say('ballLost', b.x, Math.min(b.y, 700)); if (b.y > FLOOR) this.falls++; this.giveBall(); }
  }
  /** the late reveller slides home on whatever you draw to his seat */
  private revel(dt: number): void { const r = this.rev!, q = this.d.reveller!; if (r.mode === 'blocked') { if (this.strokes.some((s) => s.state === 'set' && s.nodes.some((n) => Math.hypot(n.x - r.x, n.y - r.y - 14) < 26))) { r.mode = 'slide'; r.vx = Math.sign(q.to[0] - r.x) * 90; r.vy = -60; this.say('rev', r.x, r.y); } return; }
    r.vy += GRAV * dt; r.x += r.vx * dt; r.y += r.vy * dt; this.touch(r, dt); if (r.ground === 'roof' && Math.abs(r.vx) < 90) r.vx = Math.sign(q.to[0] - r.x) * 80; r.dir = r.vx >= 0 ? 1 : -1; r.ang = r.ground ? Math.atan2(r.nx, -r.ny) * DEG : r.ang;
    if (Math.hypot(r.x - q.to[0], r.y - q.to[1]) < 40) { this.revHome = true; this.secret = true; this.say('revHome', r.x, r.y); this.say('secret', r.x, r.y); } else if (r.y > FLOOR || r.x < -20 || r.x > 740) { Object.assign(r, { x: q.x, y: q.y - 15, vx: 0, vy: 0, mode: 'blocked', ang: 0 }); this.say('rev', r.x, r.y, 1); } }
  private fall(s: Stroke, dt: number): void {
    const N = s.nodes; let cx = 0, cy = 0; for (const n of N) { cx += n.x; cy += n.y; } cx /= N.length; cy /= N.length; let I = 0; for (const n of N) I += (n.x - cx) ** 2 + (n.y - cy) ** 2; I = I / N.length + 60; s.vy += GRAV * 0.62 * dt; if (this.gust) s.vx += this.gust * 0.2 * dt; let touch = false, px = 0, py = 0;
    for (const n of N) { const hit = (ox: number, oy: number, R: number) => { const dx = n.x - ox, dy = n.y - oy, D = Math.hypot(dx, dy); if (D >= R || D < 0.001) return; touch = true; const nx = dx / D, ny = dy / D, rx = n.x - cx, ry = n.y - cy, vx = s.vx - s.w * ry, vy = s.vy + s.w * rx, vn = vx * nx + vy * ny, rn = rx * ny - ry * nx; px = Math.abs(nx * (R - D)) > Math.abs(px) ? nx * (R - D) : px; py = Math.abs(ny * (R - D)) > Math.abs(py) ? ny * (R - D) : py; if (vn >= 0) return; const j = (-1.12 * vn) / (1 + (rn * rn) / I), vt = -vx * ny + vy * nx, rt = rx * nx + ry * ny, jt = clamp(-vt / (1 + (rt * rt) / I), -0.35 * j, 0.35 * j); s.vx += nx * j - ny * jt; s.vy += ny * j + nx * jt; s.w += (rn * j + rt * jt) / I; if (j > 260) this.noise(n.x, n.y, 150); };
      for (const q of this.segs) if (q.on && q.mat !== 'cloth') { const [ox, oy] = closest(q.ax, q.ay, q.bx, q.by, n.x, n.y); hit(ox, oy, ICE); } for (const o of this.strokes) if (o !== s && o.state === 'set') for (const m of o.nodes) if (Math.abs(m.x - n.x) < 20 && Math.abs(m.y - n.y) < 20) hit(m.x, m.y, ICE * 2 - 2); }
    s.w = clamp(s.w, -9, 9) * (1 - 0.3 * dt); const c = Math.cos(s.w * dt), q = Math.sin(s.w * dt), mx = s.vx * dt + px * 0.6, my = s.vy * dt + py * 0.6, w = this.d.water; let wet = false; for (const n of N) { const x = n.x - cx, y = n.y - cy; n.x = cx + x * c - y * q + mx; n.y = cy + x * q + y * c + my; if (w && n.y > w.y && n.x > w.x0 && n.x < w.x1) wet = true; }
    if (wet) { s.vy *= 0.8; s.vx *= 0.96; s.w *= 0.9; let deep = 0; for (const n of N) deep = Math.max(deep, n.y - w!.y); if (deep > 5) { s.vy -= GRAV * 1.5 * dt; } if (Math.abs(s.vy) < 60 || s.age > 1.6) { for (const n of N) if (n.y > w!.y - 6) n.root = true; s.nodes.forEach((n) => { if (n.root) n.y = w!.y; }); this.say('water', cx, w!.y); this.weld(s, true); return; } }
    s.rest = touch && Math.hypot(s.vx, s.vy) < 46 && Math.abs(s.w) < 0.5 ? s.rest + dt : 0; if ((s.rest > 0.16 || (touch && s.age > 2.6)) && s.state === 'fall') { this.weld(s, true); this.say('set', cx, cy, 0); return; }
    if (N.every((n) => n.y > FLOOR + 30)) { this.drop(s); }
  }
}
const actor = (x: number, y: number, r: number): Actor => ({ x, y, vx: 0, vy: 0, r, dir: 1, mode: 'walk', nx: 0, ny: -1, ground: null, on: null, node: null, roof: 0, air: 0, ang: 0, tries: 0, ver: -1, wait: 0, spin: 0, head: 1, reach: x, spring: false, last: -1, from: -1 });
function pointV(s: Stroke, x: number, y: number): [number, number] { let cx = 0, cy = 0; for (const n of s.nodes) { cx += n.x; cy += n.y; } cx /= s.nodes.length; cy /= s.nodes.length; return [s.vx - s.w * (y - cy), s.vy + s.w * (x - cx)]; }
const dist = (s: Seg, x: number, y: number): number => { const [cx, cy] = closest(s.ax, s.ay, s.bx, s.by, x, y); return Math.hypot(cx - x, cy - y); };
export function closest(ax: number, ay: number, bx: number, by: number, x: number, y: number): [number, number, number] { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? clamp(((x - ax) * dx + (y - ay) * dy) / L, 0, 1) : 0; return [ax + dx * t, ay + dy * t, t]; }
