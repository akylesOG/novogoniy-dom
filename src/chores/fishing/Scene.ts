import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { addLampGlow, addLightSpill, addSnowStreaks, applyCinematicLook, ensureLookTextures, LOOK_TEX } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { bakeFish, bakeScene, fishKey, fishSize, geoFor, sceneKey, slabKey, SPECIES, type Geo, type Species } from './art';

type Img = Phaser.GameObjects.Image;
type St = 'drill' | 'drop' | 'wait' | 'bite' | 'reel' | 'land' | 'end';
interface Book { book: Partial<Record<Species, number>>; last: Species[] }

const D = { deco: 4, spill: 6, fish: 8, slab: 12, hole: 13, line: 14.5, float: 14.6, land: 16, auger: 17 } as const;
const TOTAL = 3;
const SCALE: Record<Species, number> = { perch: 0.85, ruffe: 0.85, roach: 0.85, pike: 0.8, gold: 0.85 };
const SLOTS = [215, 610, 480];

/**
 * ICE FISHING on the pond (room 'pond'). Drill (swirl) → drop the line (tap) → watch the float, tap/pull when it
 * dives (fake nibbles first; too early = the fish escapes, gently) → swipe up to reel → the fish flips onto the snow.
 * 3 fish per run. Saved state = the fish book { book, last }.
 */
export default class FishingScene extends ChoreScene {
  private G!: Geo;
  private st: St = 'drill';
  private fast = false;
  private seq: Species[] = [];
  private bookData: Book = { book: {}, last: [] };
  private swirl = 0;
  private swirlNeed = 15.7;
  private lastA = 0;
  private lastY = 0;
  private sndT = 0;
  private augerPhase = 0;
  private holeW = 0;
  private waterT = 0;
  private bites: { t: number; real: boolean }[] = [];
  private evIdx = 0;
  private nibT = 0;
  private biteEnd = 0;
  private target: Species = 'perch';
  private side = 1;
  private fish?: Img;
  private glow?: Img;
  private depthY = 0;
  private hookY = 0;
  private reelNeed = 650;
  private reelGot = 0;
  private reelProg = 0;
  private escapes = 0;
  private caught: Species[] = [];
  private isNew = false;
  private bob = 0;
  private dive = 0;
  private tipJit = 0;
  private lineOn = false;
  private holeG!: Phaser.GameObjects.Graphics;
  private augerG!: Phaser.GameObjects.Graphics;
  private lineG!: Phaser.GameObjects.Graphics;
  private rodG!: Phaser.GameObjects.Graphics;
  private bookG!: Phaser.GameObjects.Graphics;
  private floatImg!: Img;
  private slabL!: Img;
  private slabR!: Img;
  private shaft!: Img;
  private chips!: Phaser.GameObjects.Particles.ParticleEmitter;
  private count!: Pill;
  private bang?: Phaser.GameObjects.Text;
  private bookIcons: { img: Img; txt: Phaser.GameObjects.Text; sp: Species }[] = [];
  private decor: { img: Img; vx: number }[] = [];

  constructor() { super('fishing'); }

  protected build(): void {
    Object.assign(this, {
      st: 'drill', swirl: 0, holeW: 0, evIdx: 0, bites: [], nibT: 0, escapes: 0, caught: [], isNew: false, bob: 0, dive: 0, lineOn: false,
      fish: undefined, glow: undefined, bang: undefined, reelGot: 0, reelProg: 0, bookIcons: [], decor: [], waterT: 0, sndT: 0, augerPhase: 0, tipJit: 0,
    });
    const q = new URLSearchParams(location.search);
    this.fast = q.get('fishFast') === '1';
    this.swirlNeed = this.fast ? 4 : 15.7;
    this.seq = (q.get('fishSeq') ?? '').split(',').filter((s): s is Species => (SPECIES as string[]).includes(s));
    const saved = store.chore('fishing').state as Partial<Book> | undefined;
    this.bookData = { book: { ...(saved?.book ?? {}) }, last: [] };
    this.G = geoFor(H);
    const G = this.G;

    bakeFish(this);
    bakeScene(this, H, G);
    ensureLookTextures(this);
    this.add.image(0, 0, sceneKey(H)).setOrigin(0).setDepth(0);

    // ice slab (cross-section) with a gap that grows as the hole is drilled
    this.slabL = this.add.image(0, G.S, slabKey).setOrigin(0).setDepth(D.slab);
    this.slabR = this.add.image(0, G.S, slabKey).setOrigin(0).setDepth(D.slab);
    this.setGap(0);

    // underwater: light from the hole, bubbles, shy background fish
    this.shaft = addLightSpill(this, G.holeX, G.waterTop, 300, G.floor - G.waterTop, 0xb8e4ff, 0, D.spill);
    this.add.particles(0, 0, 'dot', {
      x: { min: 0, max: W }, y: { min: G.floor - 20, max: G.floor }, speedY: { min: -46, max: -80 }, speedX: { min: -8, max: 8 },
      lifespan: 7000, scale: { start: 0.12, end: 0.3 }, alpha: { start: 0.3, end: 0 }, frequency: 420, tint: 0xbfe8ff,
    }).setDepth(D.deco);
    (['perch', 'roach', 'ruffe', 'perch', 'roach'] as Species[]).forEach((s, i) => {
      const img = this.add.image(Phaser.Math.Between(0, W), G.waterTop + 120 + i * 80 + (i % 2) * 20, fishKey(s)).setScale(0.3 + (i % 3) * 0.05)
        .setTint(0x2e5f80).setAlpha(0.45).setDepth(D.deco);
      const vx = (i % 2 ? -1 : 1) * (10 + i * 4);
      img.setFlipX(vx < 0);
      this.decor.push({ img, vx });
    });

    // surface: lantern with a warm glow, the hole, the rod
    this.add.image(92, G.S - 4, 'fishing.lantern').setOrigin(0.5, 1).setDepth(D.hole);
    addLampGlow(this, 92, G.S - 4 - 100, 0xffa646, 170, { depth: 18 });
    addLightSpill(this, 92, G.S - 100, 380, 110, 0xffa646, 0.32, D.hole - 1);
    this.holeG = this.add.graphics().setDepth(D.hole);
    this.lineG = this.add.graphics().setDepth(D.line);
    this.rodG = this.add.graphics().setDepth(D.land - 1);
    this.augerG = this.add.graphics().setDepth(D.auger);
    this.floatImg = this.add.image(G.holeX, G.waterTop, 'fishing.float').setOrigin(0.5, 0.78).setDepth(D.float).setVisible(false).setScale(0.8);
    this.chips = this.add.particles(G.holeX, G.holeY, 'dot', {
      speedX: { min: -170, max: 170 }, speedY: { min: -300, max: -100 }, gravityY: 760, lifespan: 650, scale: { start: 0.55, end: 0.1 },
      tint: [0xf4f7fb, 0xcfe6f6, 0x9fd0ee], emitting: false,
    }).setDepth(D.auger + 1);

    addSnowStreaks(this);
    applyCinematicLook(this);
    this.buildHud();
    this.drawHole();
    this.drawAuger();
    this.setHint(this.tt('drill'));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over && over.length) return;
      this.lastY = p.y; this.lastA = this.angleOf(p);
      if (this.st === 'drop') this.dropLine();
      else if (this.st === 'wait' || this.st === 'bite') this.attempt();
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const dy = this.lastY - p.y; this.lastY = p.y;
      if (this.st === 'drill') this.onSwirl(p);
      else if (this.st === 'bite' && dy > 14) this.attempt();
      else if (this.st === 'reel' && dy > 0) this.pull(dy);
    });
  }

  // ── helpers ──────────────────────────────────────────────────────────────────────────────────
  private setGap(g: number): void {
    const l = this.G.holeX - g / 2, r = this.G.holeX + g / 2, h = this.slabL.height;
    this.slabL.setCrop(0, 0, l, h);
    this.slabR.setCrop(r, 0, W - r, h);
  }
  private angleOf(p: { x: number; y: number }): number { return Math.atan2(p.y - this.G.holeY, p.x - this.G.holeX); }
  private dispW(): number { return fishSize(this.target).w * SCALE[this.target]; }
  private rnd(a: number, b: number): number { return Phaser.Math.FloatBetween(a, b); }

  private pickSpecies(): Species {
    if (this.seq[this.caught.length]) return this.seq[this.caught.length];
    const n = Math.min(store.chore('fishing').timesDone, 10);
    const w: [Species, number][] = [['perch', 38], ['ruffe', 28], ['roach', 28], ['pike', 5.5 + n * 0.6], ['gold', 0.5 + n * 0.15]];
    let r = Math.random() * w.reduce((s, x) => s + x[1], 0);
    for (const [sp, wt] of w) { if ((r -= wt) <= 0) return sp; }
    return 'perch';
  }

  // ── HUD ──────────────────────────────────────────────────────────────────────────────────────
  private buildHud(): void {
    this.count = pill(this, this.rows.right - 70, this.rows.top + 38, `0/${TOTAL}`, undefined, { icon: '🐟', width: 140 });
    const by = this.rows.bottom - 46;
    this.bookG = this.add.graphics().setDepth(2000);
    this.bookG.fillStyle(FOCAL.ink, 0.45); this.bookG.fillRoundedRect(36, by - 52, W - 72, 104, 36);
    SPECIES.forEach((sp, i) => {
      const x = 360 + (i - 2) * 124, sz = fishSize(sp);
      const img = this.add.image(x, by - 10, fishKey(sp)).setScale(Math.min(96 / sz.w, 54 / sz.h)).setDepth(2001);
      const txt = this.add.text(x, by + 30, '', { fontFamily: FONT_UI, fontSize: '20px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5).setDepth(2001);
      this.bookIcons.push({ img, txt, sp });
    });
    this.refreshBook();
  }
  private refreshBook(): void {
    for (const { img, txt, sp } of this.bookIcons) {
      const known = (this.bookData.book[sp] ?? 0) > 0;
      if (known) img.clearTint().setAlpha(1); else img.setTint(0x0a1424).setAlpha(0.7);
      txt.setText(known ? this.tt(`sp.${sp}`) : '?').setColor(hex(known ? FOCAL.snow : 0x8794b4));
    }
    this.count.setLabel(`${this.caught.length}/${TOTAL}`);
  }

  // ── 1. drill ─────────────────────────────────────────────────────────────────────────────────
  private onSwirl(p: Phaser.Input.Pointer): void {
    const dx = p.x - this.G.holeX, dy = p.y - this.G.holeY, r = Math.hypot(dx, dy);
    if (r < 24 || r > 320) { this.lastA = this.angleOf(p); return; }
    const a = this.angleOf(p);
    let da = a - this.lastA;
    if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
    this.lastA = a;
    if (Math.abs(da) > 1.5) return;
    this.swirl += Math.abs(da);
    this.augerPhase += Math.abs(da) * 1.4;
    this.holeW = 100 * Math.min(1, this.swirl / this.swirlNeed);
    this.setGap(this.holeW);
    this.shaft.setAlpha(0.25 * (this.holeW / 100));
    if (this.time.now - this.sndT > 140) {
      this.sndT = this.time.now;
      this.sfx('scrape', { pitch: 0.8 + (this.swirl / this.swirlNeed) * 0.5, volume: 0.5 });
      this.chips.explode(3);
    }
    this.drawHole(); this.drawAuger();
    if (this.swirl >= this.swirlNeed) this.drilled();
  }
  private drilled(): void {
    this.st = 'drop';
    this.holeW = 100; this.setGap(100); this.drawHole();
    this.sfx('crunch'); this.chips.explode(16); this.juice.sparkle(this.G.holeX, this.G.holeY, 0xcfeaff, 8);
    this.tweens.add({ targets: this.augerG, y: -260, alpha: 0, duration: 600, ease: 'Cubic.easeIn', delay: 250 });
    this.time.delayedCall(500, () => { this.drawRod(); this.setHint(this.tt('drop')); });
  }

  // ── 2. drop the line ─────────────────────────────────────────────────────────────────────────
  private dropLine(): void {
    this.st = 'wait';
    const G = this.G;
    this.depthY = G.waterTop + this.rnd(210, 270);
    this.hookY = this.depthY;
    this.lineOn = true; this.dive = 0; this.bob = 0;
    this.floatImg.setVisible(true).setScale(0.01);
    this.tweens.add({ targets: this.floatImg, scale: 0.8, duration: 350, ease: 'Back.easeOut' });
    this.sfx('pop', { pitch: 0.8 }); this.juice.puff(G.holeX, G.waterTop - 10, 0xcfeaff, 6);
    this.target = this.pickSpecies();
    this.reelNeed = (this.target === 'pike' ? 1500 : this.target === 'gold' ? 950 : 650) * (this.fast ? 0.4 : 1);
    this.spawnFish();
    this.startWait();
    this.setHint(this.tt('wait'));
  }
  private spawnFish(): void {
    this.fish?.destroy(); this.glow?.destroy();
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.fish = this.add.image(this.G.holeX + this.side * -420, this.hookY, fishKey(this.target)).setScale(SCALE[this.target]).setDepth(D.fish);
    this.fish.setData('x', this.fish.x);
    if (this.target === 'gold') {
      this.glow = this.add.image(0, 0, LOOK_TEX.bloom).setDisplaySize(300, 300).setTint(0xffd45a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(D.fish - 1);
    }
  }
  private startWait(): void {
    this.waterT = 0; this.evIdx = 0; this.nibT = 0;
    const nFake = this.fast ? 1 : Phaser.Math.Between(1, 3);
    let t = this.fast ? 0.6 : this.rnd(1.8, 3);
    this.bites = [];
    for (let i = 0; i < nFake; i++) { this.bites.push({ t, real: false }); t += this.fast ? 0.9 : this.rnd(1.3, 2.2); }
    this.bites.push({ t: t + (this.fast ? 0.2 : 0.4), real: true });
  }

  // ── 3. wait / bite ───────────────────────────────────────────────────────────────────────────
  private nibble(): void {
    this.nibT = 0.75;
    this.sfx('tap', { pitch: 1.3, volume: 0.4 });
    this.juice.puff(this.G.holeX, this.G.waterTop - 6, 0xcfeaff, 3);
  }
  private openBite(): void {
    this.st = 'bite';
    this.biteEnd = this.time.now + (this.fast ? 9000 : 1800);
    this.sfx('bell', { pitch: 1.2, volume: 0.7 });
    this.setHint(this.tt('bite'));
    this.bang = this.add.text(this.G.holeX + 70, this.G.waterTop - 90, '!', { fontFamily: FONT_UI, fontSize: '76px', fontStyle: 'bold', color: hex(FOCAL.gold), stroke: hex(FOCAL.ink), strokeThickness: 8 })
      .setOrigin(0.5).setDepth(D.auger).setScale(0.1);
    this.tweens.add({ targets: this.bang, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.juice.puff(this.G.holeX, this.G.waterTop - 6, 0xcfeaff, 8);
  }
  private clearBang(): void { this.bang?.destroy(); this.bang = undefined; }

  private attempt(): void {
    if (this.st === 'bite') this.hooked();
    else if (this.st === 'wait') this.escape('early');
  }
  private escape(why: 'early' | 'missed'): void {
    if (this.st !== 'wait' && this.st !== 'bite') return;
    this.st = 'land'; // busy: ignore input while the fish swims off
    this.clearBang();
    this.escapes++;
    this.sfx('pop', { pitch: 0.6, volume: 0.6 });
    this.setHint(this.tt(why));
    const f = this.fish;
    if (f) this.tweens.add({ targets: f, alpha: 0, duration: 700, onComplete: () => f.destroy() });
    this.glow?.destroy(); this.glow = undefined;
    this.fish = undefined;
    this.time.delayedCall(this.fast ? 500 : 1800, () => {
      if (this.st !== 'land') return;
      this.target = this.pickSpecies();
      this.reelNeed = (this.target === 'pike' ? 1500 : this.target === 'gold' ? 950 : 650) * (this.fast ? 0.4 : 1);
      this.spawnFish(); this.startWait();
      this.st = 'wait';
      this.setHint(this.tt('wait'));
    });
  }

  // ── 4. reel ──────────────────────────────────────────────────────────────────────────────────
  private hooked(): void {
    this.st = 'reel';
    this.clearBang();
    this.reelGot = 0; this.reelProg = 0;
    this.sfx('whoosh', { pitch: 1.1 });
    this.juice.puff(this.G.holeX, this.G.waterTop - 6, 0xcfeaff, 10);
    this.floatImg.setVisible(false);
    if (this.target === 'gold') { this.sfx('sparkle'); this.juice.sparkle(this.G.holeX, this.hookY, FOCAL.gold, 14); }
    this.setHint(this.tt('reel'));
  }
  private pull(dy: number): void {
    this.reelGot += dy;
    this.reelProg = Math.min(1, this.reelGot / this.reelNeed);
    if (this.time.now - this.sndT > 160) {
      this.sndT = this.time.now; this.sfx('squish', { pitch: 0.8 + this.reelProg * 0.6, volume: 0.4 });
      this.juice.puff(this.G.holeX + this.rnd(-30, 30), this.hookY, 0xcfeaff, 2);
    }
    if (this.reelProg >= 1) this.land();
  }
  private land(): void {
    const f = this.fish;
    if (!f) return;
    this.st = 'land';
    this.lineOn = false;
    const idx = this.caught.length, sp = this.target;
    const tx = SLOTS[idx % SLOTS.length], ty = this.G.S - 52;
    const s0 = f.scale, s1 = 0.5, a0 = f.angle, a1 = (idx % 2 ? -1 : 1) * 7;
    f.setDepth(D.land); this.glow?.setDepth(D.land - 1);
    this.sfx('whoosh', { pitch: 1.4 });
    const o = { t: 0 }, sx = f.x, sy = f.y;
    this.tweens.add({
      targets: o, t: 1, duration: 850, ease: 'Sine.easeInOut',
      onUpdate: () => {
        f.x = sx + (tx - sx) * o.t;
        f.y = sy + (ty - sy) * o.t - Math.sin(Math.PI * o.t) * 280;
        f.setScale(s0 + (s1 - s0) * o.t);
        f.setAngle(a0 + (a1 - a0 - this.side * 360) * o.t);
      },
      onComplete: () => this.landed(f, sp, tx, ty),
    });
  }
  private landed(f: Img, sp: Species, x: number, y: number): void {
    f.setAngle(f.angle % 360);
    this.sfx('thud'); this.juice.puff(x, y + 10, 0xffffff, 10);
    this.juice.squash(f, 0.14);
    this.tweens.add({ targets: f, y: y - 22, angle: f.angle + 6, duration: 180, yoyo: true, repeat: 2, delay: 200, ease: 'Sine.easeOut' });
    this.glow?.setPosition(x, y);
    this.caught.push(sp);
    this.isNew = !(this.bookData.book[sp] ?? 0);
    this.bookData.book[sp] = (this.bookData.book[sp] ?? 0) + 1;
    this.bookData.last = [...this.caught];
    store.setChoreState('fishing', this.bookData);
    this.fish = undefined; this.glow = undefined;
    this.refreshBook();
    const ic = this.bookIcons.find((b) => b.sp === sp);
    if (ic) this.juice.pop(ic.img, 0.3);
    this.toast(sp, this.isNew, x);
    if (sp === 'gold') { this.sfx('sparkle'); this.juice.sparkle(x, y, FOCAL.gold, 24); }
    this.setHint('');
    if (this.caught.length >= TOTAL) {
      this.st = 'end';
      this.time.delayedCall(2300, () => this.complete({ quality: Math.max(0.3, 1 - 0.15 * this.escapes) }, this.bookData));
    } else {
      this.time.delayedCall(1900, () => { this.st = 'drop'; this.floatImg.setVisible(false); this.setHint(this.tt('drop')); });
    }
  }
  private toast(sp: Species, isNew: boolean, x: number): void {
    const cx = Phaser.Math.Clamp(x, 200, 520), cy = this.G.S - 190;
    const c = this.add.container(cx, cy).setDepth(2100).setAlpha(0);
    const name = this.add.text(0, isNew ? 20 : 0, this.tt('sp.' + sp), { fontFamily: FONT_UI, fontSize: '44px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 7 }).setOrigin(0.5);
    const g = this.add.graphics();
    const w = Math.max(name.width + 60, 240), h = isNew ? 130 : 76;
    g.fillStyle(FOCAL.ink, 0.55); g.fillRoundedRect(-w / 2, -h / 2, w, h, 36);
    c.add([g, name]);
    if (isNew) {
      c.add(this.add.text(0, -26, this.tt('newTag'), { fontFamily: FONT_UI, fontSize: '36px', fontStyle: 'bold', color: hex(FOCAL.gold), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5));
      this.sfx('chime'); this.juice.sparkle(cx, cy, FOCAL.gold, 12);
    }
    this.tweens.add({ targets: c, alpha: 1, y: cy - 10, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, duration: 400, delay: 1500, onComplete: () => c.destroy() });
  }

  // ── drawing ──────────────────────────────────────────────────────────────────────────────────
  private drawHole(): void {
    const g = this.holeG, { holeX: x, holeY: y } = this.G, w = this.holeW;
    g.clear();
    if (w <= 0) return;
    g.fillStyle(0xffffff, 0.55); g.fillEllipse(x, y + 2, w * 1.3, w * 0.42);
    g.fillStyle(0x6fa6c8, 1); g.fillEllipse(x, y, w * 1.12, w * 0.36);
    g.fillStyle(0x0f3050, 1); g.fillEllipse(x, y + 2, w * 0.96, w * 0.3);
    g.fillStyle(0x6fc0e8, 0.35); g.fillEllipse(x - w * 0.14, y - 1, w * 0.36, w * 0.08);
  }
  private drawAuger(): void {
    const g = this.augerG, { holeX: x, holeY: y } = this.G, p = this.augerPhase;
    g.clear();
    const top = -210, sink = Math.min(1, this.swirl / this.swirlNeed) * 16;
    g.setPosition(0, sink);
    g.fillStyle(0xb9c4d6, 1); g.fillRect(x - 7, y + top, 14, -top - 6);
    g.fillStyle(0xffffff, 0.45); g.fillRect(x - 4, y + top, 4, -top - 6);
    // spiral blade
    g.lineStyle(10, 0xe8eef8, 1);
    g.beginPath();
    for (let k = 0; k <= 40; k++) { const yy = y - 110 + k * 3.5, xx = x + Math.sin(p * 1.2 + k * 0.5) * 22; if (k === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy); }
    g.strokePath();
    g.fillStyle(0xe8eef8, 1); g.fillTriangle(x - 12, y - 8, x + 12, y - 8, x, y + 14);
    // spinning T-handle
    const hx = Math.cos(p) * 62, hy = y + top;
    g.lineStyle(10, FOCAL.woodDark, 1); g.lineBetween(x - hx, hy, x + hx, hy);
    g.fillStyle(FOCAL.wood, 1); g.fillCircle(x - hx, hy, 14); g.fillCircle(x + hx, hy, 14);
  }
  private drawRod(): void {
    const g = this.rodG, G = this.G;
    g.clear();
    g.lineStyle(9, FOCAL.woodDark, 1); g.lineBetween(640, G.S - 6, 372, G.S - 175);
    g.lineStyle(5, FOCAL.wood, 1); g.lineBetween(640, G.S - 6, 372, G.S - 175);
    g.fillStyle(0x6a7a96, 1); g.fillCircle(600, G.S - 30, 14);
  }
  private tip(): { x: number; y: number } { return { x: 372, y: this.G.S - 175 + this.tipJit }; }

  // ── frame loop ───────────────────────────────────────────────────────────────────────────────
  update(_t: number, dtMs: number): void {
    const dt = Math.min(0.1, dtMs / 1000), G = this.G, now = this.time.now / 1000;
    for (const d of this.decor) {
      d.img.x += d.vx * dt;
      if (d.img.x > W + 120) d.img.x = -120; else if (d.img.x < -120) d.img.x = W + 120;
    }
    if (this.st === 'drill') this.drawAuger();
    if (this.st === 'wait' || this.st === 'bite') this.stepWait(dt, now);
    if (this.st === 'reel') this.stepReel(dt, now);
    // float + line
    this.bob = Math.sin(now * 2.2) * 1.6;
    const fy = G.waterTop - 2 + this.bob + this.dive;
    this.floatImg.setPosition(G.holeX, fy);
    this.lineG.clear();
    if (this.lineOn) {
      const tp = this.tip();
      this.lineG.lineStyle(2.5, 0xf4f7fb, 0.85);
      const fl = this.st === 'reel' ? this.hookY : fy - 54;
      this.lineG.lineBetween(tp.x, tp.y, G.holeX, fl);
      if (this.st !== 'reel') this.lineG.lineBetween(G.holeX, fy + 14, G.holeX, this.hookY);
      this.lineG.lineStyle(4, 0xc9d3e6, 1); this.lineG.beginPath(); this.lineG.arc(G.holeX + 6, this.hookY + 8, 8, -0.6, 3.2, false); this.lineG.strokePath();
    }
    if (this.glow && this.fish) this.glow.setPosition(this.fish.x, this.fish.y).setAlpha(0.4 + Math.sin(now * 4) * 0.12);
    this.expose();
  }

  private stepWait(dt: number, now: number): void {
    const G = this.G, f = this.fish;
    this.waterT += dt;
    if (this.st === 'wait') {
      const ev = this.bites[this.evIdx];
      if (ev && this.waterT >= ev.t && this.nibT <= 0) { this.evIdx++; if (ev.real) this.openBite(); else this.nibble(); }
    } else if (this.time.now > this.biteEnd) this.escape('missed');
    if (this.nibT > 0) this.nibT -= dt;
    // float: little dips on a nibble, a big dive on a bite
    const dip = this.nibT > 0 ? Math.abs(Math.sin(this.nibT * 9)) * 9 : 0;
    const want = this.st === 'bite' ? 34 + Math.sin(now * 14) * 3 : dip;
    this.dive += (want - this.dive) * Math.min(1, dt * 14);
    this.tipJit = this.st === 'bite' ? Math.sin(now * 40) * 3 : dip * 0.3;
    if (!f) return;
    const near = this.st === 'bite' || this.nibT > 0;
    const faceRight = this.side > 0;
    const mouthX = G.holeX - this.side * (this.dispW() / 2 - 8);
    const wander = G.holeX + Math.sin(now * 0.5 + this.side) * 300 * (this.side > 0 ? 1 : -1);
    const tx = near ? mouthX : wander;
    const prev = f.x;
    f.x += (tx - f.x) * Math.min(1, dt * (near ? 4 : 1.2));
    f.y += (this.hookY - 6 + (near ? 0 : Math.sin(now * 1.3) * 26) - f.y) * Math.min(1, dt * 3);
    f.setFlipX(near ? !faceRight : f.x < prev);
    f.setAngle(Math.sin(now * 3) * 3);
  }

  private stepReel(dt: number, now: number): void {
    const G = this.G, f = this.fish;
    if (!this.input.activePointer.isDown && this.reelProg < 1) {
      this.reelGot = Math.max(0, this.reelGot - 30 * dt);
      this.reelProg = this.reelGot / this.reelNeed;
    }
    this.hookY = this.depthY + (G.waterTop - 6 - this.depthY) * this.reelProg;
    this.tipJit = Math.sin(now * 30) * 3;
    if (!f) return;
    const hang = this.side > 0 ? -90 : 90;
    const tug = Math.sin(now * 9) * 10 * (this.target === 'pike' ? 1.6 : 1);
    f.setFlipX(this.side < 0);
    f.angle += (hang + tug - f.angle) * Math.min(1, dt * 10);
    f.setPosition(G.holeX + Math.sin(now * 5) * 8, this.hookY + this.dispW() / 2 - 8);
  }

  private expose(): void {
    const f = this.fish;
    (window as unknown as { __fishing?: unknown }).__fishing = {
      state: this.st, done: this.st === 'end', H, holeX: this.G.holeX, holeY: this.G.holeY, waterTop: this.G.waterTop,
      swirl: Math.round(this.swirl * 100) / 100, swirlNeed: this.swirlNeed,
      target: this.target, nibbling: this.nibT > 0, biteOpen: this.st === 'bite',
      reelProg: Math.round(this.reelProg * 100) / 100, reelNeed: this.reelNeed,
      caught: this.caught.slice(), escapes: this.escapes, book: this.bookData.book, isNew: this.isNew,
      fish: f ? { x: Math.round(f.x), y: Math.round(f.y) } : null,
    };
  }
}
