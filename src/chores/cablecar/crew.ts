import type Phaser from 'phaser';
import type { Mountain } from '../../mountain';
import { ROOM, skin, SKIN_K, type Face } from './art';
import { BODY, isPerson, type Gear, type Id, type Ride, type Shot, type Wish } from './data';
import { Body, box, disc, ToyBox, type Contact } from './toy';

/** One passenger or thing: a body in the toy box, a picture, a mood. */
export class Actor {
  b: Body | null = null; im!: Phaser.GameObjects.Image; faces = 1; m = 0.5; wish: Wish | null = null; state = 0; com = 0; fall = 0; cool = 0; frame = -1; air = 0; startle = 0; near = 0; hx = 0; hy = 0; gone = false; joy = 0; eat = 0; readonly person: boolean;
  constructor(readonly id: Id, readonly v: number) { this.person = isPerson(id); }
  get upright(): boolean { return !!this.b && Math.abs(this.b.r) < 0.9; }
}
export function makeBody(id: Id, slow: number): [Body, number] {
  const q = BODY[id], { w, h, m } = q, fr = q.fr * slow, x = w / 2, y = h / 2;
  if (q.kind === 'ball') return [new Body(id, [disc(x, id === 'ball' ? 30 : 12)], m, fr, id === 'ball' ? 0.45 : 0.35), 0];
  if (q.kind === 'bath') return [new Body(id, [[-60, 16, 60, 16, 52, 42, -52, 42], [-84, -40, -72, -40, -54, 18, -68, 18], [72, -40, 84, -40, 68, 18, 54, 18]].map((p) => p.map((n) => (n * w) / 164)), m, q.fr, 0.1, 14), 14];
  if (q.kind === 'person') { const com = h * 0.16; return [new Body(id, [[-x * 0.62, -y, x * 0.62, -y, x, y * 0.1, x, y - 7, x - 7, y, -x + 7, y, -x, y - 7, -x, y * 0.1]], m, fr, 0.08, com), com]; }
  if (id === 'cake') return [new Body(id, [[-x * 0.52, -y, x * 0.52, -y, x, y - 14, x, y, -x, y, -x, y - 14]], m, fr, 0.05, 10), 10];
  if (id === 'cello' || id === 'fir') { const com = h * 0.17; return [new Body(id, [[-x * 0.4, -y, x * 0.4, -y, x, y * 0.35, x * 0.8, y, -x * 0.8, y, -x, y * 0.35]], m, fr, 0.15, com), com]; }
  return [new Body(id, [box(w, h, 3)], m, fr, 0.1), 0];
}
export type CrewEvent = { t: 'hit'; a: Actor; o: Actor | null; v: number } | { t: 'cake'; a: Actor } | { t: 'eat'; a: Actor } | { t: 'happy'; a: Actor } | { t: 'jolt'; a: Actor } | { t: 'fell'; a: Actor };
/** Everybody in the cabin: bodies, balance on their own two feet, wishes and moods. */
export class Crew {
  readonly box = new ToyBox(ROOM.w, ROOM.h); readonly all: Actor[] = []; readonly ev: CrewEvent[] = []; held: Actor | null = null; live = false; hx = 0; hy = 0; ux = 0; private slow: number; private cosy: number; private t = 0;
  constructor(s: Phaser.Scene, M: Mountain, ride: Ride, gear: readonly Gear[], salt = 0) {
    this.slow = gear.includes('carpet') ? 1.4 : 1; this.cosy = gear.includes('stove') ? 0.006 : 0; let g = salt; for (const id of ride.cast) { const a = new Actor(id, id === 'gift' ? g++ : 0), k = skin(M, s, id, a.v); a.faces = k.faces; a.im = s.add.image(0, 0, k.key, k.faces > 0 ? 'f0' : undefined).setScale(SKIN_K); const w = isPerson(id) ? ride.wishes[id] : undefined; a.wish = w ?? null; a.m = !w ? 0.7 : w.k === 'wild' ? 0.2 : w.k === 'near' ? 0.3 : w.k === 'view' ? 0.35 : 0.85; this.all.push(a); }
  }
  get inside(): Actor[] { return this.all.filter((a) => a.b); }
  find(id: Id): Actor | undefined { return this.all.find((a) => a.id === id); }
  /** put somebody into the cabin (box coordinates) */
  board(a: Actor, x: number, y: number): void { const [b, com] = makeBody(a.id, this.slow); a.com = com; a.b = b; const q = BODY[a.id]; b.put(Math.max(-ROOM.w / 2 + q.w / 2 + 2, Math.min(ROOM.w / 2 - q.w / 2 - 2, x)), Math.max(-ROOM.h + q.h / 2 + com + 2, Math.min(-q.h / 2 + com - 2, y))); this.box.add(b); }
  leave(a: Actor): void { if (a.b) { this.box.remove(a.b); a.b = null; } }
  /** a free place on the floor */
  spot(a: Actor): [number, number] { const w = BODY[a.id].w, L = ROOM.w / 2 - w / 2 - 4; let best = 0, bs = -1e9; for (let i = 0; i <= 24; i++) { const x = -L + (i / 24) * 2 * L; let s = 0; for (const o of this.inside) { const d = Math.abs(o.b!.x - x) - (w + BODY[o.id].w) / 2; if (d < 0) s += d * 3; } s -= Math.abs(this.lean() * 2.6 * 0 + (this.lean() > 0 ? x : -x)) * 0.01 - Math.abs(x) * 0.004; if (this.lean() * x < 0) s += 1; if (s > bs) { bs = s; best = x; } } return [best, bs < -6 ? -ROOM.h + BODY[a.id].h : -BODY[a.id].h / 2 - 30]; }
  /** −1…1: which side is heavier */
  lean(): number { let m = 0, x = 0; for (const a of this.all) if (a.b) { m += a.b.m; x += a.b.m * a.b.x; } return m ? (x / (m + 3)) / (ROOM.w / 2) : 0; }
  pick(x: number, y: number, r = 84): Actor | null { let best: Actor | null = null, bd = r; for (const a of this.all) if (a.b) { const q = BODY[a.id], dx = Math.max(0, Math.abs(a.b.x - x) - q.w * 0.32), dy = Math.max(0, Math.abs(a.b.y - a.com - y) - q.h * 0.36), d = Math.hypot(dx, dy) + (a.id === 'bath' ? 26 : a.id === 'mandarin' ? -14 : 0); if (d < bd) { bd = d; best = a; } } return best; }
  grab(a: Actor | null): void { if (this.held?.b) { this.held.b.held = false; const b = this.held.b; b.vx *= 0.5; b.vy *= 0.5; } this.held = a; if (a?.b) a.b.held = true; }
  /** the cabin drops from under everybody */
  toss(j: number): void { for (const a of this.all) if (a.b && !a.b.held) { const k = 0.88 + ((a.v * 37 + a.id.length * 13) % 10) * 0.025; a.b.vy -= j * k; a.b.w += (((a.id.charCodeAt(0) * 7 + a.v * 5) % 9) - 4) * j * 0.0011 * (a.person ? 0.5 : 1); } }
  step(dt: number, r: number, acc: number, moving: number): void {
    const B = this.box; this.t += dt; B.gx = 1500 * Math.sin(r) - acc * 0.5; B.gy = 1500 * Math.cos(r); const q = this.held; if (q?.b) { const b = q.b, w = BODY[q.id], X = ROOM.w / 2 - w.w * 0.4, tx = Math.max(-X, Math.min(X, this.hx)), ty = Math.max(-ROOM.h + w.h * 0.45, Math.min(-w.h / 2 + q.com + 2, this.hy)), f = (d: number) => Math.max(-900, Math.min(900, d * 15)); b.vx = f(tx - b.x); b.vy = f(ty - b.y); b.w = -b.r * 13; }
    for (const a of this.all) { const b = a.b; if (!b || !(a.person || a.id === 'goat' || a.id === 'cat') || b.held) continue; let d = b.r + r * 0.8; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > 1.05) { if (!a.fall) this.ev.push({ t: 'fell', a }); a.fall += dt; } else if (Math.abs(d) < 0.4) a.fall = 0; const up = a.fall > 0.75, low = a.fall > 0 && !up; if (up && b.ground && Math.abs(d) > 0.5) b.vy -= 26; const k = low ? 6 : up ? 95 : 62; b.w += (-Math.max(-1.3, Math.min(1.3, d)) * k - b.w * (low ? 2 : 8)) * dt; }
    B.step(dt); for (const h of B.hits) this.hit(h); this.moods(dt, r, moving);
  }
  private of(b: Body | null): Actor | null { return b ? this.all.find((a) => a.b === b) ?? null : null; }
  private hit(h: Contact): void {
    const a = this.of(h.a), o = this.of(h.b); if (!a) return; if (h.hit > 170 && a.cool <= 0) { a.cool = 0.16; this.ev.push({ t: 'hit', a, o, v: h.hit }); }
    for (const q of [a, o]) if (q?.b && !q.b.held) { if (q.id === 'cake' && this.live && h.hit > 300 && q.eat <= 0) { q.eat = 1; if (q.state < 2) { q.state = h.hit > 430 || Math.abs(q.b.r) > 0.8 ? 2 : q.state + 1; this.ev.push({ t: 'cake', a: q }); } } if (q.wish && h.hit > (q.wish.k === 'sleep' ? 360 : 270) && q.startle <= 0 && (q.wish.k === 'calm' || q.wish.k === 'sleep')) { q.startle = 1; q.m = Math.max(0, q.m - Math.min(0.26, h.hit * 0.00042)); this.ev.push({ t: 'jolt', a: q }); } }
  }
  private moods(dt: number, r: number, mv: number): void {
    const tilt = Math.abs(r); let up = 0, n = 0; for (const a of this.all) {
      const b = a.b; if (!b) continue; a.cool -= dt; a.startle = Math.max(0, a.startle - dt * 0.8); if (a.id === 'cake') { a.eat -= dt; if (Math.abs(b.r) > 1.1 && b.ground && this.live && a.state < 2 && !b.held) { a.state = 2; this.ev.push({ t: 'cake', a }); } } a.air = b.air; if (a.person) { n++; if (b.air > 0.16) up++; }
      const w = a.wish; if (w) { const was = a.m; let d = this.cosy * mv; if (w.k === 'wild') d += tilt > 0.3 ? 0.05 * (tilt / 0.3) : 0; else if (w.k === 'calm') d += tilt > 0.3 ? -0.07 * (tilt / 0.3) : 0.014 * mv; else if (w.k === 'sleep') d += 0.006 * mv; else if (w.k === 'near' || w.k === 'far') { const o = this.find(w.to), dx = o?.b ? Math.hypot(o.b.x - b.x, (o.b.y - b.y) * 0.5) - (BODY[a.id].w + BODY[w.to].w) / 2 : 999, close = dx < (w.k === 'near' && (w.to === 'tim' || w.to === 'tom') ? 140 : 46); a.near = close ? a.near + dt : 0; if (w.k === 'near') d += (close ? 0.05 : -0.014) * mv; else d += (close ? -0.075 : 0.012) * mv; if (w.to === 'goat' && this.find('cake')?.state === 3) d -= 0.03; if (a.id === 'snowman') { const s = close && a.near > 1.5 ? 3 : 0; if (a.state !== s && (s || a.m > 0.55)) a.state = s; } } else if (w.k === 'whole') { const o = this.find(w.to); if (o) d += ((1 - [0, 0.28, 0.6, 0.9][o.state]) - a.m) * 1.2; } a.m = Math.max(0, Math.min(1, a.m + d * dt)); if (was < 0.6 && a.m >= 0.6) this.ev.push({ t: 'happy', a }); }
    }
    this.ux = n ? up / n : 0; const goat = this.find('goat'), cake = this.find('cake'); if (goat?.b && cake?.b && cake.state < 3) { const d = Math.hypot(goat.b.x - cake.b.x, goat.b.y - cake.b.y); if (d < 128 && !goat.b.held && !cake.b.held && mv > 0) { goat.eat += dt; if (goat.eat > 3.4) { goat.eat = 0; cake.state = 3; this.ev.push({ t: 'eat', a: goat }); } } else goat.eat = Math.max(0, goat.eat - dt * 2); }
  }
  /** which of the four faces */
  face(a: Actor, tilt: number): Face { if (a.id === 'cake' || a.id === 'snowman' && a.state) return a.state as Face; if (a.id === 'cello' || a.id === 'samovar') return (a.faces > 1 && a.state ? 1 : 0) as Face; if (a.faces < 4) return 0; if (a.id === 'goat' && a.eat > 0.4) return 1; const wild = a.wish?.k === 'wild'; if (a.air > 0.12 || a.fall > 0) return wild ? 1 : 2; if (a.joy > 0) return 1; if (a.startle > 0) return a.id === 'sleeper' ? 2 : 3; if (Math.abs(tilt) > 0.27) return wild ? 1 : a.wish?.k === 'calm' ? 3 : 2; return a.m > 0.8 && a.wish ? 1 : a.m < 0.3 && a.wish ? 3 : 0; }
  draw(tilt: number): void { for (const a of this.all) if (a.b) { const b = a.b, c = Math.cos(b.r), s = Math.sin(b.r); a.im.setPosition(b.x + s * a.com, ROOM.floor + b.y - c * a.com).setRotation(b.r); const f = this.face(a, tilt); if (f !== a.frame) { a.frame = f; a.im.setFrame('f' + f); } } }
  shot(ride: string, c: number, has: Shot['has'], k: Shot['k'], th: number, al: number): Shot { const R = (n: number, m = 1) => Math.round(n * m) / m; return { r: ride, c, has: [...has], k, th: R(th, 100), al: R(al, 100), b: this.all.filter((a) => a.b).map((a) => [a.id, R(a.im.x), R(a.im.y), R(a.im.rotation, 100), this.face(a, th), a.v]) }; }
}
