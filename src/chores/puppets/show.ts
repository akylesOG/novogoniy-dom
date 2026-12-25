import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { W } from '../../core/style';
import { say } from '../../fair';
import { T, THINGS, type Art } from './art';
import type { Crowd } from './crowd';
import type { Gest } from './gest';
import { House } from './mood';
import { answer, GALA_ENDS, GUESTS, HELLO, IMPROV, INTER, PLAYS, PROLOGUE, type Beat } from './plays';
import { Puppet } from './puppet';
import { ACTS, type Mood, type Who } from './sim';
import { say as voice } from './sfx';
import type { Booth } from './stage';
import { Things } from './things';

export interface Env { s: Phaser.Scene; art: Art; booth: Booth; crowd: Crowd; tt(k: string, v?: Record<string, string | number>): string; hint(t: string): void; buzz(ms: number | number[]): void; rnd(): number }
type Mode = 'idle' | 'play' | 'gala' | 'free';
const MOOD: Record<Gest, Mood> = { nod: 'smile', shake: 'laugh', faint: 'dizzy', hide: 'shy', jump: 'o', dance: 'laugh', whack: 'grit', still: 'flat' }, FEELS: Record<Gest, string> = { nod: 'yes', shake: 'laugh', faint: 'sad', hide: 'hm', jump: 'whee', dance: 'sing', whack: 'hey', still: 'hm' };
const PLOT = ['fir', 'bald', 'star'];

/** The director: runs a play beat by beat, reads your movement as the answer, keeps props, hats, partners and the crowd in the same joke. */
export class Show {
  cast = new Map<Who, Puppet>(); things: Things; house: House; mode: Mode = 'idle'; state: 'off' | 'run' | 'open' | 'end' = 'off'; beat = ''; private queue: string[] = []; private wait = 0; private then = ''; private openT = 0; private beats: Record<string, Beat> = {}; play = ''; private inter: Record<number, string> = {}; private nBeat = 0; private back = ''; private bub = new Map<Who, Phaser.GameObjects.Container>(); private side = 1; private slow = 200; private hist: { t: number; x: number; y: number; l: number }[] = []; private t = 0; mirror = false; private once = new Set<string>(); private titter = 0; onEnd?: (end: string) => void; end = ''; limp = 0; private lunge = 0; private strike: { t: number; to: Puppet | null } | null = null; private nextProp = 6; log: string[] = []; private endT = 0; speed = 1; private squeak = 0; private pvx = 0; answered = 0;
  constructor(private e: Env, public hero: Puppet) { this.things = new Things(e.s, e.art.g); this.things.onHit = (t, p, sp) => this.flying(t, p, sp); this.things.onLost = (t) => { const d = this.e.crowd.one('dog'); if (d && d.c.visible) { d.pop = 1; audio.play('pp.bark', { volume: 0.6 }); if (t.x > 400) this.e.crowd.feel('laugh', 1, 0.5); } }; this.house = new House('nod'); }
  get g() { return this.e.art.g; }
  get homeY(): number { return this.g.edge + 6 * this.g.z; }
  all(): Puppet[] { return [...this.cast.values()]; }

  begin(mode: Mode, play = ''): void {
    this.clear(); this.mode = mode; this.play = play; this.nBeat = 0; this.once.clear(); this.end = ''; this.back = ''; this.log = []; this.answered = 0; const r = this.e.rnd, tastes: Gest[] = ['faint', 'dance', 'still', 'jump', 'shake', 'hide']; this.house = new House(tastes[Math.floor(r() * tastes.length)]); this.inter = {};
    if (mode === 'play') { this.beats = PLAYS.find((p) => p.id === play)!.beats; const pool = Object.keys(INTER); for (const n of [2, 4, 6]) this.inter[n] = pool.splice(Math.floor(r() * pool.length), 1)[0]; const extra = ['pan', 'pillow', 'fish', 'sausage', 'boot']; for (let i = 0; i < 2; i++) this.things.add(extra.splice(Math.floor(r() * extra.length), 1)[0], this.g.L + 50 + i * (this.g.R - this.g.L - 330) + r() * 40, this.g.edge - 60); this.back = 'start'; this.go('@hello'); }
    if (mode === 'gala') { const g = [...GUESTS].sort(() => r() - 0.5).slice(0, 5), pool = Object.keys(INTER).sort(() => r() - 0.5); this.beats = {}; g.forEach((w, i) => { const nx = i < g.length - 1 ? 'g' + (i + 1) : 'fin', on: Beat['on'] = {}; for (const [k, v] of Object.entries(IMPROV[w])) on[k as Gest] = `${v}; out:${w}; >${nx}`; this.beats['g' + i] = { do: HELLO[w], on }; if (i > 0 && i < 4) this.inter[i + 1] = pool[i]; }); const three = g.slice(0, 3); this.beats.fin = { do: three.map((w) => 'in:' + w).join('; ') + '; all:swell; cry:again', on: { any: 'all:dance; >!top', whack: 'all:faint; >!top', still: 'all:still; >!top' } }; this.go('g0'); }
    if (mode === 'free') { this.state = 'run'; this.nextProp = 4; this.newGuest(); }
  }
  newGuest(): void { const r = this.e.rnd, on = this.all().map((p) => p.who), pool = GUESTS.filter((w) => !on.includes(w)); const w = pool[Math.floor(r() * pool.length)]; if (on.length > 1) this.run([`out:${on[0]}`, ...HELLO[w].split(';')], ''); else this.run(HELLO[w].split(';'), ''); }
  clear(): void { for (const p of this.cast.values()) p.destroy(); this.cast.clear(); this.things.clear(); this.bub.forEach((b) => b.active && b.destroy()); this.bub.clear(); this.queue = []; this.wait = 0; this.state = 'off'; this.mirror = false; this.mode = 'idle'; this.limp = 0; this.strike = null; this.hero.doffAll(); this.hero.drop(); this.e.crowd.crying = 0; if (this.e.booth.dark) this.e.booth.lights(true); }

  skip(b: string): void { this.back = ''; this.go(b); }
  // ── the script
  private go(b: string): void { this.beat = b; this.nBeat++; this.log.push(b); this.run(this.at(b).do.split(';'), 'open'); }
  private at(b: string): Beat { return b === '@hello' ? PROLOGUE : b.startsWith('@') ? INTER[b.slice(1)] : this.beats[b]; }
  private run(steps: string[], then: string): void { this.queue = steps.map((s) => s.trim()).filter(Boolean); this.then = then; this.state = 'run'; this.wait = 0; }
  private jump(to: string): void {
    if (to === '*') { const b = this.back; this.back = ''; this.go(b); return; } if (to.startsWith('!')) { this.finale(to.slice(1)); return; }
    const i = this.inter[this.nBeat]; if (i && !this.back) { delete this.inter[this.nBeat]; this.back = to; this.go('@' + i); return; } this.go(to);
  }
  private step(raw: string): number {
    const [op, arg = ''] = raw.split(':'), [a, b] = arg.split(','), p = a === 'P' ? this.hero : this.cast.get(a as Who), g = this.g, z = g.z, C = this.e.crowd, B = this.e.booth;
    switch (op) {
      case 'in': if (!p || p.hid) { this.enter(a as Who); return 0.6; } return 0.05;
      case 'lurk': this.enter(a as Who); { const q = this.cast.get(a as Who)!; q.lurk = true; q.hid = true; } return 0.7;
      case 'out': if (p) { p.hid = true; p.lurk = false; p.on = false; } return 0.45;
      case 'say': { if (!p) return 0; const t = this.e.tt('s.' + b), [x, y] = p.topOf(); this.bub.get(p.who)?.destroy(); const c = say(this.e.s, this.e.art.P, x, Math.max(g.top + 66, y - 4), t, 1150 + t.length * 45, 1400, [6, W - 6]); c.once('destroy', () => { if (this.bub.get(p.who) === c) this.bub.delete(p.who); }); this.bub.set(p.who, c); p.play('talk'); voice(p.who, 'talk'); return 0.72 + t.length * 0.034; }
      case 'act': return p ? p.play(b) * 0.86 : 0; case 'all': this.all().forEach((q, i) => this.e.s.time.delayedCall(i * 110, () => q.on && q.play(a))); return (ACTS[a]?.d ?? 0.5) * 0.85 + 0.2;
      case 'w': return Number(a); case 'wear': if (p) { p.wear(b); audio.play('pp.boing', { volume: 0.4 }); const t = this.things.find(b); if (t) this.things.remove(t); } return 0.25;
      case 'hat': if (p) this.pop(p); return 0.18; case 'give': if (p) { const t = this.things.find(b); if (t) this.things.remove(t); p.take(b); audio.play('pp.swish', { volume: 0.4 }); } return 0.25; case 'take': p?.drop(); return 0.1;
      case 'prop': this.things.add(a, b ? Number(b) : (this.all()[0]?.x ?? 420) - 40, g.top + 90, (this.e.rnd() - 0.5) * 120, 0); return 0.45; case 'rm': { const t = this.things.find(a); if (t) this.things.remove(t); for (const q of [this.hero, ...this.all()]) { if (q.held?.k === a) q.drop(); if (q !== this.hero) q.doff(a); } return 0.05; }
      case 'swap': { const t = this.things.find(a), x = t?.x ?? 400; if (t) this.things.remove(t); this.things.add(b, x, g.edge - 130 * z); audio.play('pp.rustle', { volume: 0.8 }); return 0.3; }
      case 'eat': { const q = b === 'held' ? null : b === 'hat' ? this.cast.get('M') : null; if (b === 'held') this.hero.drop(); else if (q) q.doff(); else { const t = this.things.find(b); if (t) this.things.remove(t); } audio.play('pp.bite', { volume: 0.7 }); return p ? p.play('eat') * 0.9 : 0.3; }
      case 'set': if (a === 'fall') { B.fall(); const v = this.nearest(B.flatX + 170); this.e.s.time.delayedCall(420 / this.speed, () => { if (v && v.on && Math.abs(v.x - B.flatX - 170) < 150) v.play('recoil'); if (Math.abs(this.hero.x - B.flatX - 130) < 110) this.bonk(this.hero, 0, 240); }); return 1.05; } if (a === 'up') { B.raise(); return 0.6; } if (a === 'bite') { B.bite(); return 0.45; } if (a === 'snow') { B.dump(); return 0.6; } if (a === 'dark') { B.lights(false); return 0.7; } if (a === 'light') { B.lights(true); return 0.4; } return 0;
      case 'cry': C.shout(a); return 0.55; case 'crowd': if (a === 'laugh') C.laugh(2); if (a === 'gasp') C.gasp(); if (a === 'clap') { C.clap(1.8); audio.play('pp.claps', { volume: 0.6 }); } if (a === 'aww') { C.feel('smile', 2); audio.play('pp.aww', { volume: 0.7 }); } if (a === 'hush') C.feel('gasp', 1.4, 0.5); if (a === 'baby') C.cry(true); if (a === 'peek') { C.cry(false); C.feel('smile', 1.6); } return 0.5;
      case 'fx': { const q = b === 'P' ? this.hero : this.cast.get(b as Who), t = this.things.find(b), [x, y] = q ? q.topOf() : t ? [t.x, t.y - 40] : [360, g.edge - 160]; B.fx(a, x, y + 30, a === 'hearts' ? 9 : 22); if (a === 'needles') audio.play('pp.rustle', { volume: 0.8 }); if (a === 'hearts') audio.play('pp.ding', { volume: 0.5, pitch: 1.3 }); return 0.3; }
      case 'grow': if (p) { p.size = Number(b); audio.play('pp.boing', { volume: 0.5, pitch: Number(b) > 1 ? 0.6 : 1.5 }); } return 0.6; case 'nose': if (p) { let k: string | null = b === 'off' ? null : b; if (b === 'held') { k = this.hero.drop() ?? 'bublik'; } p.setNose(k); audio.play(k ? 'pp.boing' : 'pp.bite', { volume: 0.6 }); } return 0.4;
      case 'fly': if (p) { p.feel('o', 2); voice(p.who, 'whee'); audio.play('pp.swish', { volume: 0.7 }); this.e.s.tweens.add({ targets: p, air: (g.edge - g.top) * 1.55, duration: 620 / this.speed, ease: 'Quad.easeOut' }); } return 1; case 'land': if (p) { this.e.s.tweens.add({ targets: p, air: 0, duration: 560 / this.speed, ease: 'Bounce.easeOut' }); audio.play('pp.thud', { volume: 0.6 }); } return 0.8; case 'glow': p?.shine(); audio.play('pp.ding', { volume: 0.7, pitch: 0.7 }); return 0.5;
      case 'mitt': { const x = 380, im = this.e.s.add.image(x, g.top - 460 * z, T('mitt')).setOrigin(0.5, 0).setScale(z * 0.92).setDepth(66), gift = this.e.s.add.image(x, 0, T('th.gift')).setScale(z / 1.05).setDepth(67), f = (): void => { gift.setPosition(x, im.y + 408 * z * 0.92 + 44 * z); }; f(); audio.play('pp.ding', { volume: 0.6, pitch: 0.5 }); this.e.s.tweens.add({ targets: im, y: g.edge - 500 * z, duration: 1100 / this.speed, ease: 'Sine.easeOut', onUpdate: f, onComplete: () => { gift.destroy(); this.things.add('gift', x, g.edge - 62 * z); B.fx('stars', x, g.edge - 90, 16); this.e.s.tweens.add({ targets: im, y: g.top - 520 * z, delay: 260, duration: 900 / this.speed, onComplete: () => im.destroy() }); } }); return 2.3; }
      case 'dog': { const d = C.one('dog'); if (!d) return 0; const x0 = d.x, y0 = d.y, tx = Phaser.Math.Clamp(this.hero.x + 110, 120, 620); audio.play('pp.bark', { volume: 0.7 }); this.e.s.tweens.add({ targets: d, x: tx, y: g.edge + 14, duration: 420 / this.speed, ease: 'Quad.easeOut', onComplete: () => { const k = this.hero.drop() ?? this.hero.doff(); const t = this.things.list.find((q) => !PLOT.includes(q.k)); if (!k && t) this.things.remove(t); audio.play('pp.bite', { volume: 0.7 }); this.hero.feel('o', 1.2); this.e.s.tweens.add({ targets: d, x: x0, y: y0, delay: 260, duration: 520 / this.speed, ease: 'Quad.easeIn' }); } }); return 0.9; }
      default: return 0;
    }
  }
  private enter(w: Who): void { let p = this.cast.get(w); const g = this.g; if (!p) { const x = this.slot(this.cast.size, this.cast.size + 1); p = new Puppet(this.e.s, this.e.art, w, x, g.edge + 330 * g.z, 20 + this.cast.size); p.y = this.homeY; this.cast.set(w, p); if (w === 'X') p.base = 'shy'; if (w === 'C' || w === 'M') p.base = 'proud'; } p.hid = false; p.on = true; p.lurk = false; audio.play('pp.swish', { volume: 0.4, pitch: 0.8 }); if (this.cast.size > 1 || w !== 'G') voice(w, 'hey', 0.4); }
  /** partners keep to the side you are not on, and shuffle over when you invade it */
  private slot(i: number, n: number): number { const g = this.g, z = g.z, wall = g.R - 104 * z, x = wall - i * Math.min(118 * z, 340 / Math.max(1, n)); return this.side > 0 ? x : g.L + g.R - x; }
  private nearest(x = this.hero.x): Puppet | null { let b: Puppet | null = null, d = 1e9; for (const p of this.cast.values()) { if (p.out || !p.on) continue; const q = Math.abs(p.x - x); if (q < d) { d = q; b = p; } } return b; }
  private pop(p: Puppet): void { const k = p.doff(); if (!k) return; const [x, y] = p.topOf(), d = Math.sign(p.x - this.hero.x) || 1; this.things.add(k, x, y, -d * (90 + Math.random() * 190), -560 * this.g.z, p); audio.play('pp.boing', { volume: 0.5 }); }

  // ── knocks
  bonk(p: Puppet, vx: number, vy: number, prop = 'stick'): void {
    const d = Math.sign(vx) || 1, [x, y] = p.body.headAt(0, -70); p.body.hit(d * (p !== this.hero && (d > 0 ? this.g.R - p.x : p.x - this.g.L) < 190 * this.g.z ? 330 : 620) * this.g.z, vy - 120); p.feel('dizzy', 0.9); if (p !== this.hero && !p.act) p.play('recoil'); const s = THINGS[prop]?.snd ?? 'poof'; audio.play('pp.' + s, { volume: 0.75 }); this.e.booth.fx(prop === 'pillow' ? 'feathers' : prop === 'snowball' ? 'snow' : 'stars', x, y, prop === 'pillow' ? 22 : 9); if (prop === 'pan') { p.body.hit(300, 0); this.hero.body.hit(-260 * d, 0); } this.e.buzz(prop === 'pan' ? [12, 40, 12] : 14);
  }
  private flying(t: { k: string; x: number; vx: number; vy: number; by: Puppet | null }, p: Puppet, _sp: number): void {
    const mine = t.by === this.hero; if (THINGS[t.k].hat && p.worn.length < 5 && !['fir', 'bald'].includes(t.k) && (t.vy > 0 || t.k === 'bublik')) { p.wear(t.k); p.body.hit(t.vx * 0.3, 160); audio.play('pp.boing', { volume: 0.6, pitch: 1 + p.worn.length * 0.12 }); const q = this.things.list.find((x) => x === t); if (q) this.things.remove(q); this.house.bonus(0.4); this.e.crowd.laugh(1); if (p === this.hero && p.worn.filter((w) => w.k !== 'beard').length >= 3 && !this.once.has('hats')) { this.once.add('hats'); this.e.crowd.shout('hats'); this.e.crowd.laugh(2); } return; }
    this.bonk(p, t.vx, 100, t.k); if (mine || p === this.hero) { this.house.bonus(0.5); this.e.crowd.laugh(2); }
  }
  /** the tap: pick up what lies by the hand, else swing */
  private tap(): boolean {
    const h = this.hero, [x, y] = h.body.hand(), z = this.g.z; if (!h.held) { const t = this.things.near(x, y + 30 * z, 105 * z); if (t && !(this.mode !== 'free' && PLOT.includes(t.k))) { this.grab(t.k, t.x); this.things.remove(t); return false; } h.take('stick'); audio.play('pp.swish', { volume: 0.5, pitch: 1.4 }); }
    h.body.whack(); h.feel('grit', 0.5); audio.play('pp.swish', { volume: 0.6 }); voice(h.who, 'hey', 0.55); let to: Puppet | null = null, d = 330 * z; for (const p of this.cast.values()) { if (p.out || !p.on) continue; const q = Math.abs(p.x - h.x); if (q < d) { d = q; to = p; } } if (to) { h.body.dir = Math.sign(to.x - h.x) || 1; this.lunge = to.x - h.body.dir * 118 * z - h.x; } this.strike = { t: 0.15, to }; return true;
  }
  private grab(k: string, x: number): void { const h = this.hero; if (THINGS[k].hat && !['bublik', 'fir', 'bald'].includes(k)) { h.wear(k); audio.play('pp.boing', { volume: 0.5 }); } else { h.take(k); audio.play('pp.swish', { volume: 0.45, pitch: 1.3 }); } h.body.dir = Math.sign(x - h.x) || h.body.dir; this.e.buzz(8); }

  // ── your movement
  gest(q: Gest): void {
    const h = this.hero; let hit = false; if (q === 'whack') { if (!this.tap()) return; hit = !!this.strike?.to; } else { h.feel(MOOD[q], q === 'still' ? 1.6 : 1.1); if (q !== 'still' && q !== 'hide') voice(h.who, FEELS[q], 0.6); if (q === 'faint') this.limp = 1.3; }
    if (q === 'shake' && h.held && h.held.k !== 'stick') { const [x, y] = h.body.hand(), k = h.drop()!; this.things.add(k, x, y - 20, h.body.dir * 760, -330, h); audio.play('pp.swish', { volume: 0.7 }); }
    if (this.mirror) { this.e.booth.medal(q, false); this.e.crowd.clap(1.2, 0.6); audio.play('pp.claps', { volume: 0.4 }); this.house.bonus(0.2); this.answered++; return; } if (this.mode === 'idle') { this.e.booth.medal(q, false); return; }
    if (this.state === 'run' && this.then === 'open' && !this.queue.length) this.unlock(); const free = this.mode === 'free' && this.state !== 'end', live = this.state === 'open' || (free && !this.queue.length);
    if (!live) { this.e.booth.medal(q, true); if (hit && this.t - this.titter > 1.6) { this.titter = this.t; this.house.bonus(0.15); this.e.s.time.delayedCall(180, () => this.e.crowd.laugh(1)); } return; }
    const wild = this.e.booth.fallen || this.e.booth.dark || this.beat.startsWith('@'), v = this.house.gag({ g: q, after: this.openT, hit, prop: q === 'whack' ? h.held?.k : undefined, mishap: wild }); this.answered++; this.e.booth.medal(q, v.stale); this.e.buzz(10); const lag = q === 'whack' ? 260 : 330;
    this.e.s.time.delayedCall(lag / this.speed, () => { this.e.crowd.laugh(v.level); if (v.level >= 2) audio.play(v.level === 3 ? 'pp.badum' : 'pp.ding', { volume: 0.35 }); if (v.stale) this.e.crowd.shout('bored', 'boy'); else if (v.callback && v.level > 1) this.e.crowd.shout('again'); if (v.grump === 1) this.e.crowd.twitch(); if (v.grump === 2) { this.e.crowd.burst(); this.e.hint(this.e.tt('grump')); this.e.s.time.delayedCall(2200, () => this.e.hint('')); } });
    if (q === 'faint' && !this.once.has('wake')) { this.once.add('wake'); this.e.s.time.delayedCall(900, () => this.e.crowd.shout('wake')); }
    if (free) { const w = this.nearest()?.who; if (w && w !== 'P' && w !== 'H') this.run(IMPROV[w][q].split(';'), ''); return; }
    this.reply(q, lag / 1000 + 0.12);
  }
  private reply(q: Gest, after: number): void { this.e.hint(''); this.e.booth.wave = 0; for (const p of this.cast.values()) if (p.lurk) { p.lurk = false; p.hid = false; } const s = answer(this.at(this.beat), q).split(';').map((x) => x.trim()), last = s.pop()!; this.run([`w:${after}`, ...s], last); }
  private unlock(): void { this.state = 'open'; this.openT = 0; this.e.booth.wave = 0; }

  // ── the last bow: everybody copies you, a beat late
  private finale(end: string): void {
    if (end === 'near') { const p = this.nearest(); const w = p && 'MGX'.includes(p.who) ? p.who : 'X'; end = 'd' + w; this.cast.get(w)?.wear('star'); } if (end === 'top') { const c = this.house.count, n = (...k: Gest[]): number => k.reduce((a, g) => a + (c[g] ?? 0), 0), v: [string, number][] = [['hits', n('whack') + 0.1], ['faints', n('faint', 'hide')], ['dances', n('jump', 'dance', 'shake') * 0.8], ['quiet', n('nod', 'still')]]; end = v.sort((x, y) => y[1] - x[1])[0][0]; if (!(end in GALA_ENDS)) end = 'dances'; }
    this.end = end; this.state = 'end'; this.endT = 0; if (this.e.booth.dark) this.e.booth.lights(true); this.e.booth.raise(); this.e.crowd.laugh(2); this.e.s.time.delayedCall(700 / this.speed, () => { if (this.state !== 'end') return; audio.play('pp.tada', { volume: 0.7 }); audio.playMusic('puppets'); this.mirror = true; this.e.booth.fx('confetti', 0, 0, 60); this.e.crowd.clap(3); audio.play('pp.claps', { volume: 0.7 }); this.e.hint(this.e.tt('bow')); });
    const need = [...(PLAYS.find((p) => p.id === this.play)?.beats ? ['M', 'G'] : [])] as Who[]; for (const w of need) if (this.cast.size < 3) this.enter(w); this.all().forEach((p) => { p.lurk = false; p.hid = false; p.on = true; p.air = 0; p.y = this.homeY; });
  }

  update(dt: number, tx: number, ty: number, held: boolean): void {
    this.t += dt; const h = this.hero, g = this.g, z = g.z; this.limp = Math.max(0, this.limp - dt); if (this.limp > 0 && this.limp < 0.9 && h.body.vy < -300) this.limp = 0;
    // the partner's lines
    this.wait -= dt; let guard = 0; while (this.state === 'run' && this.wait <= 0 && guard++ < 9) { const s = this.queue.shift(); if (s === undefined) { if (this.then === 'open') this.unlock(); else if (this.then.startsWith('>')) this.jump(this.then.slice(1)); else if (this.mode === 'free') { this.state = 'run'; this.wait = 0; } break; } this.wait = this.step(s); }
    if (this.state === 'open') { const o = this.openT; this.openT += dt; if (o < 6 && this.openT >= 6) { this.e.hint(this.e.tt('tip')); this.e.booth.wave = 1; } if (this.openT > 12) this.reply('still', 0.1); }
    if (this.state === 'end') { const o = this.endT; this.endT += dt; if (o < 7.4 && this.endT >= 7.4) { this.e.hint(''); this.e.booth.curtains(false, 900 / this.speed, true, () => this.onEnd?.(this.end)); } }
    if (this.mode === 'free') { this.nextProp -= dt; if (this.nextProp < 0) { this.nextProp = 7 + Math.random() * 6; if (this.things.list.length < 6) { const k = ['pan', 'pillow', 'fish', 'sausage', 'bublik', 'bublik', 'snowball', 'boot', 'bucket', 'beard', 'ball', 'star', 'tophat', 'kokoshnik'][Math.floor(Math.random() * 14)]; this.things.add(k, g.L + 60 + Math.random() * (g.R - g.L - 120), g.top + 40, 0, 40); audio.play('pp.swish', { volume: 0.4 }); } } }
    if (this.house.tick(dt, this.state === 'open')) { this.e.crowd.shout('rain'); for (let i = 0; i < 9; i++) this.e.s.time.delayedCall(i * 130, () => { if (this.mode !== 'idle') this.things.add('bublik', i % 3 ? g.L + 50 + Math.random() * (g.R - g.L - 100) : h.x + (Math.random() - 0.5) * 60, g.top + 20, 0, 120); }); }
    // who stands where
    this.slow += (h.x - this.slow) * Math.min(1, dt * 1.6); if (this.side > 0 && this.slow > 430) this.side = -1; if (this.side < 0 && this.slow < 290) this.side = 1; const on = this.all().filter((p) => p.on || !p.out); let i = 0; this.hist.push({ t: this.t, x: h.body.hx, y: h.body.hy, l: this.limp }); while (this.hist.length > 80) this.hist.shift();
    for (const p of [...this.cast.values()]) {
      const n = on.length; if (this.mirror) { const d = 0.13 + i * 0.15; let q = this.hist[0]; for (const s of this.hist) if (this.t - s.t >= d) q = s; else break; const home = this.slot(i, n); p.act = null; p.body.dir = h.body.dir; p.look = [W / 2, g.crowd + 200]; p.feel('laugh', 0.2); p.limpK = q.l > 0 ? 1 : 0; p.update(dt, Phaser.Math.Clamp(home + (q.x - this.slow) * 0.8, g.L + 40, g.R - 40), q.y); i++; continue; }
      if (p.lurk) { const d = h.body.dir, x = Phaser.Math.Clamp(h.x - d * 165 * z, g.L + 60, g.R - 60); if (Math.abs(x - p.home) > 130 * z) { p.hid = true; if (p.out) p.home = x; } else { p.home += (x - p.home) * Math.min(1, dt * 3); p.hid = false; p.y = this.homeY + 26 * z + 10 * Math.sin(this.t * 5); } p.feel('laugh', 0.2); }
      else { const x = p.on ? this.slot(i, n) : p.home; if (Math.abs(x - p.home) > 6 && !p.act) p.home += Math.sign(x - p.home) * Math.min(Math.abs(x - p.home), 620 * dt); if (p.on) p.y = this.homeY - (Math.abs(x - p.home) > 20 ? 14 * Math.abs(Math.sin(this.t * 12)) : 0); }
      if (p.act !== 'look') p.body.dir = Math.sign(h.x - p.x) || 1; p.look = p.act === 'look' || p.act === 'still' ? [W / 2, g.crowd + 260] : h.body.headAt(0, -70); i++; p.update(dt); if (!p.on && p.out && p.hid) { p.destroy(); this.cast.delete(p.who); continue; }
      // shoulders: rush into somebody and they feel it
      const dx = p.x - h.x; if (Math.abs(dx) < 74 * z && Math.abs(h.body.vx) > 420 && !p.out && !h.out && !p.act) { p.body.hit(h.body.vx * 0.7, -60); p.play('recoil'); audio.play('pp.poof', { volume: 0.5 }); this.house.bonus(0.1); }
    }
    // the hero
    this.lunge *= Math.exp(-dt * 7); const near = this.nearest(), lurks = !!near?.lurk; if (Math.abs(h.body.vx) > 130) { if (!near || lurks || Math.abs(h.body.vx) > 700) h.body.dir = Math.sign(h.body.vx); } else if (near && !lurks && h.body.swing === 0) h.body.dir = Math.sign(near.x - h.x) || 1; const [fx, fy] = near ? near.body.headAt(0, -70) : [W / 2, g.crowd + 220]; h.look = h.mood === 'flat' || !near ? [W / 2, g.crowd + 260] : [fx, fy]; h.limpK = this.limp > 0 ? 1 : 0; h.update(dt, tx + this.lunge, ty);
    if (this.strike) { this.strike.t -= dt; if (this.strike.t <= 0) { const { to } = this.strike; this.strike = null; if (to && !to.out && Math.abs(to.x - h.x) < 250 * z) this.bonk(to, Math.sign(to.x - h.x) * 100, 60, h.held?.k ?? 'stick'); else { h.body.hit(h.body.dir * 200, 0); if (h.held) audio.play('pp.' + (THINGS[h.held.k].snd ?? 'thud'), { volume: 0.3 }); } } }
    // cloth, squeaks, the bell; a hand that touches a thing takes it
    const sp = h.body.speed; this.squeak -= dt; if (this.squeak < 0 && sp > 520 && (Math.sign(h.body.vx) !== Math.sign(this.pvx) || sp > 1500)) { this.squeak = 0.17; const k = 1.25 - (h.body.hy - g.edge) / (520 * z); audio.play('pp.bell', { volume: Math.min(1, sp / 1500), pitch: 0.9 + Math.random() * 0.2 }); if (Math.random() < 0.55 && held) audio.play(h.who === 'P' ? 'pp.squeak' : 'pp.cloth', { volume: 0.5, pitch: Phaser.Math.Clamp(k, 0.7, 1.9) }); else audio.play('pp.cloth', { volume: Math.min(0.9, sp / 1600) }); } this.pvx = h.body.vx;
    if (sp > 60 && held && this.limp <= 0) { const [x, y] = h.body.hand(), t = this.things.near(x, y, 46 * z); if (t && t.rest && !(this.mode !== 'free' && PLOT.includes(t.k))) { const hat = THINGS[t.k].hat && t.k !== 'bublik'; if (hat ? h.worn.length < 5 : !h.held) { this.grab(t.k, t.x); this.things.remove(t); } } }
    if (h.body.hy < g.edge - 112 * z && this.mode !== 'idle' && !this.once.has('arm')) { this.once.add('arm'); this.e.crowd.shout('arm'); this.house.bonus(0.4); this.e.crowd.laugh(2); }
    this.things.update(dt, [h, ...this.cast.values()]); this.e.booth.update(dt, this.house.fresh, this.state === 'open' || this.mode === 'idle', [h, ...this.cast.values()]); this.e.booth.joy = this.mode === 'idle' ? 0.55 : Math.min(1, this.house.warm * 1.15);
  }
  hush(): void { this.bub.forEach((b) => b.active && b.destroy()); this.bub.clear(); }
  /** tests: end now */
  finish(end: string): void { this.queue = []; this.finale(end); }
}
