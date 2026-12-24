import Phaser from 'phaser';
import { audio } from '../core/audio';
import { phase as clockPhase, type DayPhase } from '../core/clock';
import { debug, markSceneReady } from '../core/debug';
import { registerStrings, scoped } from '../core/i18n';
import { uiRows } from '../core/layout';
import { PLACES, choreKey, placeChores, type ChoreDef, type PlaceId } from '../core/registry';
import { store } from '../core/save';
import { FOCAL, FONT_UI, H, PALETTES, W, hex } from '../core/style';
import { fadeIn, fadeTo, label, panel, pill, title } from '../core/ui';
import { Juice } from '../core/juice';
import { createKid, preloadKid, type Kid } from '../kid';
import { addLightSpill, addSnowStreaks, applyCinematicLook } from '../core/look';
import { addBackdrop, addSnow } from '../world';
import { EXTERIOR_TINT } from './hub/paint';
import { groundTint } from './hub/yard';
import {
  bakeCarouselHorse, bakeCarouselRoof, bakeGround, bakeLit, bakeObjects, bakeSkaters, bakeSleigh, groundKey, litKey, objTop, objectsKey,
  type Anchors,
} from './map/art';
import strings from './map/i18n';
import { addPeak } from './map/mountain';
import { densify, mapLayout, pathLength, pointAt, routeBetween, type MapLayout, type Pt, type SpotId } from './map/layout';

registerStrings('map', strings);
const tt = scoped('map');

type Img = Phaser.GameObjects.Image;
type State = 'idle' | 'card' | 'walking' | 'leaving';

/** Chores at a place that the player can see (debug-only ones only with ?debug=1). */
export function choresAt(p: PlaceId): ChoreDef[] {
  return placeChores(p).filter((c) => !c.debugOnly || debug.debug);
}

/** ?forestAll=1 opens the forest lobby before any forest chore exists (preview / tests). */
const FOREST_PREVIEW = new URLSearchParams(location.search).get('forestAll') === '1';
/** ?fairAll=1 does the same for the fair. */
const FAIR_PREVIEW = new URLSearchParams(location.search).get('fairAll') === '1';
/** ?mountainAll=1 — and for the mountain. */
const MOUNTAIN_PREVIEW = new URLSearchParams(location.search).get('mountainAll') === '1';
const isPreview = (id: SpotId): boolean => (id === 'forest' && FOREST_PREVIEW) || (id === 'fair' && FAIR_PREVIEW) || (id === 'mountain' && MOUNTAIN_PREVIEW);

const SPOTS: SpotId[] = ['home', 'pond', 'fair', 'forest', 'mountain'];
const D = { ground: 0, objects: 10, lit: 11, glow: 12, ride: 13, roof: 14, mover: 100, pills: 1500, card: 3000 } as const;

/**
 * VILLAGE MAP (scene 'map') — reached from the hub's signpost by the yard gate.
 *   - an illustrated winter village: our house, the frozen pond, the forest edge, the fair square, a church, a sleigh on the road
 *   - each place has a name pill; tap → the kid walks there along the road (tap again to skip) → the place's chore
 *     (one chore: opens it; several: a small card to pick; none yet: «Скоро!»)
 *   - chores with room 'pond' | 'forest' | 'fair' | 'mountain' appear here automatically (registry placeChores); exitToHub() of a
 *     place chore returns here with { at: room } so the kid stands at that place
 *   - ← and «Дом» go back to the hub
 */
export default class MapScene extends Phaser.Scene {
  private L!: MapLayout;
  private ph: DayPhase = 'day';
  private at: SpotId = 'home';
  private state: State = 'idle';
  private kid!: Kid;
  private kidPos: Pt = { x: 0, y: 0 };
  private road: Pt[] = [];
  private gt = 0;
  private juice!: Juice;
  private sleigh!: Img;
  private sleighD = 0;
  private sleighDir = -1;
  private sleighFade = 1;
  private horses: { img: Img; a: number }[] = [];
  private skaters: { img: Img; a: number; v: number; rx: number; ry: number; cx: number; cy: number }[] = [];
  private carousel = { x: 0, y: 0, s: 1 };
  private pills = new Map<SpotId, Phaser.GameObjects.Container>();
  private card?: Phaser.GameObjects.Container;
  private shade?: Phaser.GameObjects.Rectangle;
  private bubble?: Phaser.GameObjects.Container;
  /** test hook: how many «Скоро!» bubbles were shown, and the last one's text (bubbles fade fast) */
  private soons = { n: 0, at: '', text: '' };
  private walk?: { path: Pt[]; len: number; d: number; speed: number; onDone: () => void };
  private target = '';

  constructor() { super('map'); }

  init(data?: { at?: SpotId }): void {
    this.at = data?.at && SPOTS.includes(data.at) ? data.at : 'home';
  }

  preload(): void {
    preloadKid(this);
  }

  create(): void {
    Object.assign(this, { state: 'idle', gt: 0, horses: [], skaters: [], pills: new Map(), card: undefined, shade: undefined, bubble: undefined, soons: { n: 0, at: '', text: '' }, walk: undefined, target: '', sleighDir: -1, sleighFade: 1 });
    this.L = mapLayout(H);
    this.ph = clockPhase();
    this.juice = new Juice(this);
    fadeIn(this);
    const L = this.L;

    addBackdrop(this, { kind: 'outdoor', snow: false, horizon: Phaser.Math.Clamp(1 - (L.top - 140) / H, 0.6, 0.95) });
    bakeGround(this, L);
    addPeak(this, L, this.ph, D.ground - 1);
    const anchors = bakeObjects(this, L);
    this.add.image(0, L.top - 30, groundKey(L)).setOrigin(0).setDepth(D.ground).setTint(groundTint(this.ph));
    this.add.image(0, objTop(L), objectsKey(L)).setOrigin(0).setDepth(D.objects).setTint(EXTERIOR_TINT[this.ph]);
    this.road = densify(L.road, 14);

    this.addLights(anchors);
    this.smoke(anchors);
    this.buildCarousel(anchors);
    this.buildSkaters();
    this.buildSleigh();
    this.buildChurchBell(anchors);
    addSnow(this, { density: 0.55, depth: 900 });
    addSnowStreaks(this);
    this.buildKid();
    this.buildPills();
    this.buildUi();

    const onUpdate = (_t: number, dt: number) => this.tick(Math.min(dt, 100) / 1000);
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => this.events.off('update', onUpdate));
    // skip the walk: tap anywhere while walking
    this.input.on('pointerdown', () => { if (this.state === 'walking') this.finishWalk(); });

    audio.playMusic('hub');
    this.expose();
    applyCinematicLook(this, { phase: this.ph });
    markSceneReady('map');
  }

  // ═══════════════════════════ scenery life ═══════════════════════════

  private addLights(a: Anchors): void {
    const glow = PALETTES[this.ph].windowGlow;
    if (glow > 0.3) {
      bakeLit(this, this.L, a);
      const lit = this.add.image(0, objTop(this.L), litKey(this.L)).setOrigin(0).setDepth(D.lit).setAlpha(Math.min(1, (glow - 0.2) / 0.8));
      this.tweens.add({ targets: lit, alpha: lit.alpha * 0.9, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      for (const w of a.windows) {
        let cx = 0, cy = 0;
        for (let i = 0; i < w.pts.length; i += 2) { cx += w.pts[i]; cy += w.pts[i + 1]; }
        cx /= w.pts.length / 2; cy /= w.pts.length / 2;
        this.add.image(cx, cy, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(0.32).setAlpha(0.5 * glow).setDepth(D.glow);
        addLightSpill(this, cx, cy + 34, 90, 70, FOCAL.warmWindow, 0.42 * glow, D.glow - 0.5);
      }
      for (const p of a.lamps) {
        this.add.image(p.x, p.y, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(0.7).setAlpha(0.75 * glow).setDepth(D.glow);
        this.add.image(p.x, p.y + 60, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD).setScale(1.1, 0.35).setAlpha(0.35 * glow).setDepth(D.glow);
      }
    }
    // string lights (home gable, pond, fair tree): twinkle in 3 groups
    const groups: Img[][] = [[], [], []], glows: Img[][] = [[], [], []];
    const ga = Math.max(0.25, glow);
    a.bulbs.forEach((b, i) => {
      groups[i % 3].push(this.add.image(b.x, b.y, 'dot').setTint(b.c).setScale(0.2).setDepth(D.glow + 0.5));
      if (glow > 0.3) glows[i % 3].push(this.add.image(b.x, b.y, 'glow').setTint(b.c).setBlendMode(Phaser.BlendModes.ADD).setScale(0.14).setAlpha(ga).setDepth(D.glow));
    });
    for (let i = 0; i < 3; i++) {
      const common = { duration: 1000, delay: i * 480, yoyo: true, repeat: -1, hold: 260, ease: 'Sine.easeInOut' };
      this.tweens.add({ targets: groups[i], alpha: { from: 1, to: 0.5 }, ...common });
      if (glows[i].length) this.tweens.add({ targets: glows[i], alpha: { from: ga, to: ga * 0.2 }, ...common });
    }
  }

  private smoke(a: Anchors): void {
    const tint = this.ph === 'night' ? 0x9aa6c4 : this.ph === 'dusk' ? 0xc4bcd8 : 0xe8ecf3;
    a.chimneys.forEach((c, i) => {
      const s = this.L.s(c.y);
      const p = this.add.particles(c.x, c.y, 'bokeh', {
        speedY: { min: -20 * s, max: -12 * s }, speedX: { min: 3, max: 9 }, accelerationX: 2,
        scale: { start: 0.18 * s, end: 0.75 * s }, alpha: { start: 0.65, end: 0 }, lifespan: 5200, frequency: 700 + (i % 3) * 120, tint,
      }).setDepth(D.objects + 0.5);
      p.fastForward(5000);
    });
  }

  private buildCarousel(a: Anchors): void {
    const { x, y, s } = a.carousel;
    this.carousel = { x, y, s };
    const hk = bakeCarouselHorse(this);
    const tint = EXTERIOR_TINT[this.ph];
    for (let i = 0; i < 6; i++) this.horses.push({ img: this.add.image(x, y, hk).setScale(s * 0.95).setTint(tint), a: (i / 6) * Math.PI * 2 });
    const rk = bakeCarouselRoof(this);
    this.add.image(x, y - 50 * s, rk).setOrigin(0.5, 92 / 120).setScale(s * 0.86).setDepth(D.roof).setTint(tint);
    // roof rim lights
    if (PALETTES[this.ph].windowGlow > 0.3) {
      const bulbs: Img[] = [];
      for (let i = 0; i < 9; i++) {
        const t = (i / 8 - 0.5) * 2;
        bulbs.push(this.add.image(x + t * 54 * s, y - 49 * s + (1 - t * t) * 4 * s, 'dot').setTint(FOCAL.warmWindow).setScale(0.18).setDepth(D.roof + 0.1));
      }
      this.tweens.add({ targets: bulbs, alpha: { from: 1, to: 0.45 }, duration: 600, yoyo: true, repeat: -1, delay: this.tweens.stagger(90, {}) });
    }
  }

  private buildSkaters(): void {
    const keys = bakeSkaters(this);
    const P = this.L.pond;
    const tint = EXTERIOR_TINT[this.ph];
    keys.forEach((k, i) => {
      const s = this.L.s(P.y) * 0.9;
      const img = this.add.image(P.x, P.y, k).setOrigin(0.5, 1).setScale(s).setDepth(D.ride).setTint(tint);
      this.skaters.push({ img, a: i * 2.1, v: (i % 2 ? -1 : 1) * (0.5 + i * 0.12), rx: P.rx * (0.42 + i * 0.16), ry: P.ry * (0.36 + i * 0.14), cx: P.x + (i - 1) * 8, cy: P.y + 6 });
    });
  }

  private buildSleigh(): void {
    const key = bakeSleigh(this);
    this.sleighD = pathLength(this.road) * 0.35;
    this.sleigh = this.add.image(0, 0, key).setOrigin(0.5, 1).setTint(EXTERIOR_TINT[this.ph]).setInteractive({ useHandCursor: true });
    this.sleigh.on('pointerup', () => {
      if (this.state !== 'idle') return;
      audio.play('jingle', { volume: 0.3 });
      this.juice.squash(this.sleigh, 0.06);
    });
  }

  private buildChurchBell(a: Anchors): void {
    const b = a.bell;
    const z = this.add.zone(b.x + 20, b.y - 10, 120, 130).setInteractive({ useHandCursor: true }).setDepth(D.objects);
    let last = -9;
    z.on('pointerup', () => {
      if (this.state !== 'idle' || this.gt - last < 1.2) return;
      last = this.gt;
      audio.play('bell', { volume: 0.3 });
      this.time.delayedCall(380, () => audio.play('bell', { volume: 0.22, pitch: 0.84 }));
      this.juice.floatText(b.x, b.y - 30, tt('church'), FOCAL.snow);
    });
  }

  private buildKid(): void {
    const door = this.L.spots[this.at].door;
    this.kidPos = { ...door };
    this.kid = createKid(this, door.x, door.y, { scale: this.kidScale(door.y) });
    this.kid.setDepth(D.mover + door.y * 0.01);
    this.kid.lookAt(this.at === 'home' ? door.x + 100 : door.x - 100);
    const hit = this.add.zone(door.x, door.y - 30, 70, 80).setInteractive({ useHandCursor: true }).setDepth(D.mover);
    hit.on('pointerup', () => { if (this.state === 'idle') { this.kid.wave(); audio.play('pop', { volume: 0.4, pitch: 1.4 }); } });
    const sync = () => hit.setPosition(this.kid.x, this.kid.y - 30);
    this.events.on('update', sync);
    this.events.once('shutdown', () => this.events.off('update', sync));
  }

  private kidScale(y: number): number { return 0.165 * this.L.s(y); }

  // ═══════════════════════════ pills & UI ═══════════════════════════

  private buildPills(): void {
    for (const id of SPOTS) {
      const sp = this.L.spots[id];
      const list = id === 'home' ? [] : choresAt(id);
      const soon = id !== 'home' && list.length === 0 && !isPreview(id);
      const allDone = list.length > 0 && list.every((c) => store.isDoneToday(c.id));
      const c = this.add.container(sp.pill.x, sp.pill.y).setDepth(D.pills);
      const txt = this.add.text(0, 0, tt(id), { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
      const parts: Phaser.GameObjects.GameObject[] = [];
      let extra = 0;
      let tag: Phaser.GameObjects.Text | undefined;
      if (soon) {
        tag = this.add.text(0, 0, tt('soonTag'), { fontFamily: FONT_UI, fontSize: '19px', fontStyle: 'bold', color: hex(FOCAL.gold) }).setOrigin(0, 0.5);
        extra = tag.width + 12;
      } else if (id !== 'home') extra = 30;
      const w = Math.max(110, txt.width + 44 + extra), h = 52;
      const bg = this.add.graphics();
      bg.fillStyle(FOCAL.ink, soon ? 0.42 : 0.58).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      txt.setX(-extra / 2);
      parts.push(bg, txt);
      if (tag) { tag.setPosition(txt.x + txt.width / 2 + 10, 1); parts.push(tag); }
      if (!soon && id !== 'home') {
        const mx = txt.x + txt.width / 2 + 20;
        if (allDone) {
          // all played today: a gold star that keeps twinkling (replayable, not "finished")
          const st = this.add.image(mx, 0, 'star').setTint(FOCAL.gold).setScale(0.38);
          parts.push(st);
          this.tweens.add({ targets: st, scale: 0.46, angle: 12, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        } else {
          const g = this.add.image(mx, 0, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(0.3).setAlpha(0.8);
          const sp2 = this.add.image(mx, 0, 'spark').setTint(FOCAL.gold).setScale(0.62);
          parts.push(g, sp2);
          this.tweens.add({ targets: [g, sp2], scale: '*=1.3', duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      }
      if (id === 'home') {
        txt.setText('⌂  ' + tt(id));
        const w2 = Math.max(110, txt.width + 44);
        bg.clear().fillStyle(FOCAL.ink, 0.58).fillRoundedRect(-w2 / 2, -h / 2, w2, h, h / 2);
        txt.setX(0);
      }
      c.add(parts);
      c.setSize(Math.max(w, 120), 64).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => this.tapSpot(id));
      this.pills.set(id, c);
      // the landmark itself is tappable too
      const r = sp.hit;
      const z = this.add.zone(r.x, r.y, r.w, r.h).setInteractive({ useHandCursor: true }).setDepth(D.objects + 1);
      z.on('pointerup', () => this.tapSpot(id));
    }
  }

  private buildUi(): void {
    const rows = uiRows(this.game);
    pill(this, rows.left + 46, rows.top + 38, '', () => this.go('hub'), { icon: '←', width: 92 });
    const starPill = pill(this, rows.right - 80, rows.top + 38, String(store.get().stars), undefined, { icon: '★', width: 160 });
    const off = store.onChange((s) => starPill.setLabel(String(s.stars)));
    this.events.once('shutdown', off);
    title(this, W / 2, rows.top + 36, tt('title'), 60).setDepth(2000);
    // one soft hint line that fades away
    const hint = label(this, W / 2, rows.top + 110, tt('hint'), 26).setDepth(2000).setAlpha(0)
      .setStroke(hex(FOCAL.ink), 3).setShadow(0, 2, 'rgba(16,20,36,0.5)', 6, true, true);
    this.tweens.add({ targets: hint, alpha: 1, duration: 500, delay: 500, hold: 3800, yoyo: true });
  }

  // ═══════════════════════════ interaction ═══════════════════════════

  private tapSpot(id: SpotId): void {
    if (this.state !== 'idle') return;
    const pillC = this.pills.get(id);
    if (pillC) this.juice.pop(pillC, 0.1);
    if (id === 'home') { audio.play('tap'); this.walkTo('home', 'hub'); return; }
    const list = choresAt(id);
    if (list.length === 0 && !isPreview(id)) { this.soon(id); return; }
    audio.play('tap');
    if (id === 'pond' || id === 'forest' || id === 'fair' || id === 'mountain') this.walkTo(id, id); // these are their own lobby scenes
    else if (list.length === 1) this.walkTo(id, choreKey(list[0].id));
    else this.openCard(id, list);
  }

  private soon(id: SpotId): void {
    audio.play('pop', { volume: 0.35, pitch: 0.9 });
    const pillC = this.pills.get(id)!;
    this.juice.wobble(pillC, 5);
    this.bubble?.destroy();
    const sp = this.L.spots[id];
    const t1 = this.add.text(0, -14, tt('soon'), { fontFamily: FONT_UI, fontSize: '30px', fontStyle: 'bold', color: hex(FOCAL.gold) }).setOrigin(0.5);
    const t2 = this.add.text(0, 20, tt('soonLong'), { fontFamily: FONT_UI, fontSize: '21px', color: hex(FOCAL.snow), align: 'center', wordWrap: { width: 300 } }).setOrigin(0.5);
    const gap = 6, h = t1.height + gap + t2.height + 32;
    const w = Math.max(t1.width, t2.width) + 68;
    t1.setY(-h / 2 + 16 + t1.height / 2);
    t2.setY(t1.y + t1.height / 2 + gap + t2.height / 2);
    const bg = this.add.graphics().fillStyle(FOCAL.ink, 0.7).fillRoundedRect(-w / 2, -h / 2, w, h, 30);
    const x = Phaser.Math.Clamp(sp.pill.x, w / 2 + 16, W - w / 2 - 16);
    const y = sp.pill.y + 34 + h / 2;
    const b = this.add.container(x, y, [bg, t1, t2]).setDepth(D.pills + 1).setAlpha(0).setScale(0.9);
    this.bubble = b;
    this.soons = { n: this.soons.n + 1, at: id, text: `${t1.text} ${t2.text}` };
    this.tweens.add({ targets: b, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: b, alpha: 0, duration: 400, delay: 2400, onComplete: () => { b.destroy(); if (this.bubble === b) this.bubble = undefined; } });
    this.juice.sparkle(sp.pill.x, sp.pill.y, FOCAL.snow, 6);
  }

  private openCard(id: PlaceId, list: ChoreDef[]): void {
    this.state = 'card';
    const rowH = 96, w = 600;
    const h = 184 + list.length * rowH;
    const cx = W / 2, cy = H / 2;
    this.shade = this.add.rectangle(cx, cy, W, H, FOCAL.ink, 0).setDepth(D.card).setInteractive();
    this.tweens.add({ targets: this.shade, fillAlpha: 0.35, duration: 250 });
    this.shade.on('pointerup', () => this.closeCard());
    const card = this.add.container(cx, cy + 30).setDepth(D.card + 1).setAlpha(0);
    card.add(panel(this, 0, 0, w, h, 0.82));
    card.add(title(this, 0, -h / 2 + 52, tt(id), 54));
    card.add(label(this, 0, -h / 2 + 100, tt('pick'), 24, 0xcfd8ea));
    list.forEach((def, i) => {
      const y = -h / 2 + 150 + i * rowH + rowH / 2 - 6;
      const rec = store.chore(def.id);
      const done = store.isDoneToday(def.id);
      const row = this.add.container(0, y);
      const bg = this.add.graphics().fillStyle(0xffffff, 0.08).fillRoundedRect(-w / 2 + 24, -rowH / 2 + 6, w - 48, rowH - 12, 26);
      const icon = this.add.text(-w / 2 + 70, 0, def.icon, { fontSize: '40px' }).setOrigin(0.5);
      const name = this.add.text(-w / 2 + 112, -14, scoped(def.id)('title'), { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0, 0.5);
      const stars = this.add.text(-w / 2 + 112, 20, '★★★'.slice(0, rec.bestStars) + '☆☆☆'.slice(0, 3 - Math.min(3, rec.bestStars)),
        { fontFamily: FONT_UI, fontSize: '24px', color: hex(FOCAL.gold) }).setOrigin(0, 0.5);
      row.add([bg, icon, name, stars]);
      const chip = done ? (def.hubBadge?.(rec.state) ?? `${tt('doneToday')} ${'★'.repeat(Math.max(1, Math.min(3, rec.dayStars ?? rec.bestStars)))}`) : '';
      if (done) row.add(this.add.text(w / 2 - 50, 0, chip, { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.gold) }).setOrigin(1, 0.5));
      row.setSize(w - 48, rowH - 12).setInteractive({ useHandCursor: true });
      row.on('pointerup', () => {
        if (this.state !== 'card') return;
        audio.play('tap');
        this.closeCard(() => this.walkTo(id, choreKey(def.id)));
      });
      card.add(row);
    });
    const close = pill(this, w / 2 - 44, -h / 2 + 44, '', () => this.closeCard(), { icon: '✕', width: 70, height: 64 });
    card.add(close);
    this.card = card;
    this.tweens.add({ targets: card, alpha: 1, y: cy, duration: 320, ease: 'Back.easeOut' });
    this.expose();
  }

  private closeCard(then?: () => void): void {
    const card = this.card, shade = this.shade;
    this.card = undefined; this.shade = undefined;
    if (card) this.tweens.add({ targets: card, alpha: 0, y: card.y + 20, duration: 180, onComplete: () => card.destroy() });
    if (shade) this.tweens.add({ targets: shade, fillAlpha: 0, duration: 180, onComplete: () => shade.destroy() });
    this.state = 'idle';
    this.expose();
    then?.();
  }

  /** Kid walks along the road to the spot, then the scene fades to `key`. Tap to skip. */
  private walkTo(id: SpotId, key: string): void {
    this.state = 'walking';
    this.target = key;
    const to = this.L.spots[id].door;
    const path = routeBetween(this.road, this.kidPos, to);
    const len = pathLength(path);
    // short and skippable: at most ~3 s of walking
    const speed = Math.max(170, len / 3);
    this.walk = { path, len, d: 0, speed, onDone: () => this.go(key) };
    if (len < 8) { this.finishWalk(); return; }
    audio.play('snowstep', { volume: 0.2 });
    this.expose();
  }

  private finishWalk(): void {
    const w = this.walk;
    if (!w) return;
    this.walk = undefined;
    const end = w.path[w.path.length - 1];
    this.kidPos = { ...end };
    this.kid.setPosition(end.x, end.y).setScale(this.kidScale(end.y));
    this.kid.cheer();
    this.time.delayedCall(260, () => w.onDone());
  }

  private go(key: string): void {
    if (this.state === 'leaving') return;
    this.state = 'leaving';
    this.expose();
    fadeTo(this, key);
  }

  // ═══════════════════════════ per frame ═══════════════════════════

  private tick(dt: number): void {
    this.gt += dt;
    this.tickSleigh(dt);
    // carousel: horses ride round under the roof, bobbing
    const { x, y, s } = this.carousel;
    for (const h of this.horses) {
      h.a += dt * 0.9;
      const cs = Math.cos(h.a), sn = Math.sin(h.a);
      h.img.setPosition(x + cs * 44 * s, y - 16 * s + sn * 10 * s - Math.sin(h.a * 3) * 3 * s)
        .setFlipX(sn < 0).setDepth(sn < 0 ? D.objects + 0.2 : D.ride).setAlpha(sn < 0 ? 0.8 : 1);
    }
    for (const k of this.skaters) {
      k.a += dt * k.v * 0.6;
      const nx = k.cx + Math.cos(k.a) * k.rx, ny = k.cy + Math.sin(k.a) * k.ry;
      k.img.setFlipX(nx < k.img.x).setPosition(nx, ny).setAngle(Math.cos(k.a) * 6 * Math.sign(k.v));
    }
    // kid walking
    const w = this.walk;
    if (w && this.state === 'walking') {
      w.d += w.speed * dt;
      if (w.d >= w.len) { this.finishWalk(); }
      else {
        const p = pointAt(w.path, w.d);
        this.kidPos = { x: p.x, y: p.y };
        const bob = Math.abs(Math.sin(w.d * 0.09)) * 5 * this.L.s(p.y);
        this.kid.setPosition(p.x, p.y - bob).setScale(this.kidScale(p.y)).setDepth(D.mover + p.y * 0.01);
        if (Math.abs(p.dx) > 0.15) this.kid.lookAt(p.x + p.dx * 100);
        if (Math.floor(w.d / 46) !== Math.floor((w.d - w.speed * dt) / 46)) audio.play('snowstep', { volume: 0.1, pitch: 1.2 });
      }
    }
    if (Math.floor(this.gt * 4) !== Math.floor((this.gt - dt) * 4)) this.expose();
  }

  private tickSleigh(dt: number): void {
    const len = pathLength(this.road);
    this.sleighD += this.sleighDir * 26 * this.L.k * dt;
    // fade out at the ends (into the forest / off the bottom), then turn round
    const edge = Math.min(this.sleighD, len - this.sleighD);
    this.sleighFade = Phaser.Math.Clamp(edge / 60, 0, 1);
    if (this.sleighD <= 0 || this.sleighD >= len) {
      this.sleighD = Phaser.Math.Clamp(this.sleighD, 0, len);
      this.sleighDir *= -1;
    }
    const p = pointAt(this.road, this.sleighD);
    const s = this.L.s(p.y) * 0.62;
    const dirX = p.dx * this.sleighDir;
    const bump = Math.abs(Math.sin(this.gt * 7)) * 1.2;
    this.sleigh.setPosition(p.x, p.y - bump).setScale(s)
      .setFlipX(dirX < 0).setDepth(D.mover + p.y * 0.01).setAlpha(this.sleighFade);
  }

  // ═══════════════════════════ tests ═══════════════════════════

  private expose(): void {
    const spots = SPOTS.map((id) => {
      const sp = this.L.spots[id];
      const list = id === 'home' ? [] : choresAt(id);
      return { id, pill: sp.pill, hit: sp.hit, door: sp.door, chores: list.map((c) => c.id), soon: id !== 'home' && list.length === 0 && !isPreview(id) };
    });
    (window as unknown as { __map?: unknown }).__map = {
      state: this.state,
      at: this.at,
      kid: { x: Math.round(this.kidPos.x), y: Math.round(this.kidPos.y) },
      target: this.target,
      card: !!this.card,
      bubble: this.bubble?.active ? 'soon' : null,
      soons: { ...this.soons },
      places: PLACES,
      spots,
      sleigh: this.sleigh ? { x: Math.round(this.sleigh.x), y: Math.round(this.sleigh.y) } : null,
      H,
      /** tests: open the pick card for any place (even with one chore) */
      openCard: (id: PlaceId) => { if (this.state === 'idle' && choresAt(id).length) this.openCard(id, choresAt(id)); },
    };
  }
}
