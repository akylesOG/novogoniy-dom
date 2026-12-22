import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { now } from '../../core/clock';
import { debug } from '../../core/debug';
import { drawPath, hold, makeDraggable, type Pt, type Rect } from '../../core/input';
import { store } from '../../core/save';
import { EASE, FOCAL, FONT_TITLE, FONT_UI, H, W, hex, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { createKid, preloadKid, type Kid } from '../../kid';
import { addBackdrop, addGroundSnow } from '../../world';
import { drawBeads, drawTinsel, paintSmall as paintTreeSmall, paintTexture, paintTree, strandPts, TREE_RES } from '../tree/art';
import { fromNorm, lightRows, silhouette, type Box } from '../tree/geom';
import { FREE_ORNAMENTS, DEFAULT_TOPPER, itemFor } from '../tree/items';
import * as art from './art';
import { applyCinematicLook, addLampGlow } from '../../core/look';
import { FW_COLORS, burst, rocket } from './fireworks';
import * as T from './timing';

type Img = Phaser.GameObjects.Image;
type Step = 'intro' | 'wait' | 'write' | 'fold' | 'burn' | 'burning' | 'drop' | 'fizz' | 'drink' | 'drunk' | 'celebrate' | 'fireworks' | 'done';
type View = 'room' | 'sky';

const D = {
  sky: -95, winSnow: -94, winFx: -93, room: -90, carpet: -89, tvGlow: -62, tv: -60, face: -58, marks: -57, hands: -56, readout: -55, faceGlow: -54,
  treeGlow: -52, tree: -50, strands: -49, orn: -48, bulbs: -47, bulbGlow: -46, kid: -30,
  table: 0, candleGlow: 5, paper: 20, pencil: 30, note: 40, flame: 45, glass: 50, ash: 60, fire: 70, light: 80,
};
const LIFT = 40;
/** Seconds of holding the glass to drink it all. */
const DRINK_S = 1.8;
const LEVEL0 = 0.8;
const BULB_COLORS = [0xff5a5f, 0xffcf4a, 0x5fd38a, 0x5aa8ff, 0xff8ad8, 0xffa24a];
/** Rehearsal clock: shows 23:59:50 → 00:00:00 over the whole countdown (time-lapse). */
const REHEARSAL_SPAN_MS = 10_000;

/**
 * MIDNIGHT FINALE — the 12 chimes: write a wish, burn it on the candle, drop the ash into the glass, drink it
 * before the last chime. Then «С Новым годом!» and fireworks. Never fails; lateness only costs stars.
 * Modes: rehearsal (any day, scene-time countdown), live (Dec 31 23:55–23:59: chime 12 = real midnight),
 * after (Jan 1 00:00–00:10: straight to fireworks). See README.md.
 */
export default class FinaleScene extends ChoreScene {
  constructor() { super('finale'); }

  private mode: T.FinaleMode = 'rehearsal';
  private view: View = 'room';
  private step: Step = 'intro';
  private interval = T.REHEARSAL_INTERVAL_MS;
  private preroll = T.REHEARSAL_PREROLL_MS;
  private total = 0;
  private acc = 0;
  private counting = false;
  private midnightTs = 0;
  private chime = 0;
  private midnight = false;
  private drunkDone = false;
  private quality = 1;
  private lastTick = -1;
  private stepHint = '';

  // layout
  private L!: art.RoomLayout;
  private R = 80;
  private clockC = { x: 0, y: 0 };
  private flame = { x: 0, y: 0 };
  private glassRim = 0;
  private paperRect!: Rect;

  // objects
  private kid?: Kid;
  private hands: Img[] = [];
  private marks: Img[] = [];
  private faceGlow!: Img;
  private readout!: Phaser.GameObjects.Text;
  private flameImg!: Img;
  private candleGlow!: Img;
  private paperC!: Phaser.GameObjects.Container;
  private ink!: Phaser.GameObjects.Graphics;
  private pencil!: Img;
  private pencilHome = { x: 0, y: 0, a: 0 };
  private note?: Img;
  private ash?: Img;
  private glassC!: Phaser.GameObjects.Container;
  private liquid!: Phaser.GameObjects.Graphics;
  private glassFront!: Img;
  private bubbles: { img: Img; v: number }[] = [];
  private fizzBoost = 0;
  private level = LEVEL0;
  private drawnLevel = -1;
  private tilt = 0;
  private tiltTarget = 0;
  private drinkProgress = 0;
  private lastGulp = -1;
  private startPill?: Pill;
  private wordPills: Pill[] = [];
  private badge?: Pill;
  private titleText?: Phaser.GameObjects.Text;
  private continuePill?: Pill;
  private roomTweens: Phaser.Tweens.Tween[] = [];
  private offs: (() => void)[] = [];
  private inkLen = 0;
  private strokeRef: Pt[] | null = null;
  private strokeDrawn = 0;
  private foldTimer?: Phaser.Time.TimerEvent;
  private scratchAt = 0;

  preload(): void {
    preloadKid(this);
    for (const it of this.treeItems()) if (!this.textures.exists(it.texture)) this.load.svg(it.texture, it.url, { scale: 2 });
  }

  protected build(): void {
    Object.assign(this, {
      view: 'room', step: 'intro', acc: 0, counting: false, chime: 0, midnight: false, drunkDone: false, quality: 1, lastTick: -1,
      hands: [], marks: [], bubbles: [], fizzBoost: 0, level: LEVEL0, drawnLevel: -1, tilt: 0, tiltTarget: 0, drinkProgress: 0,
      lastGulp: -1, wordPills: [], roomTweens: [], offs: [], inkLen: 0, strokeRef: null, strokeDrawn: 0, stepHint: '',
      note: undefined, ash: undefined, startPill: undefined, badge: undefined, titleText: undefined, continuePill: undefined,
      foldTimer: undefined, kid: undefined,
    });
    const d = now();
    this.mode = T.finaleMode(d);
    const fast = new URLSearchParams(location.search).get('finaleFast') === '1' && (import.meta.env.DEV || debug.debug);
    this.interval = this.mode === 'live' ? T.LIVE_INTERVAL_MS : fast ? T.FAST_INTERVAL_MS : T.REHEARSAL_INTERVAL_MS;
    this.preroll = fast ? T.FAST_PREROLL_MS : T.REHEARSAL_PREROLL_MS;
    this.total = this.preroll + 11 * this.interval;
    this.midnightTs = T.nextMidnight(d);
    this.expose();

    if (this.mode === 'after') {
      this.quality = 0.8;
      this.buildSky();
      applyCinematicLook(this, { phase: 'night', grain: 0.2 });
      return;
    }
    audio.playMusic('night');
    this.layout();
    this.buildRoom();
    this.buildTree();
    this.buildTv();
    this.buildTable();
    this.buildIntro();
    addLampGlow(this, this.L.candle.x, this.L.candle.base - art.CANDLE_H, 0xff9a2a, 300, { depth: 600, alpha: 0.45, core: 0.2 });
    applyCinematicLook(this, { phase: 'night', grain: 0.2 });
  }

  // ───────────────────────── layout ─────────────────────────
  private layout(): void {
    const top = this.rows.top + 190;
    const tableY = Math.round(H * 0.56);
    const th = H - tableY;
    const tvW = 270, legs = 40;
    const bodyH = Phaser.Math.Clamp(Math.round((tableY - top - 110) * 0.62), 200, 250);
    const tvY = tableY - 14 - legs - bodyH;
    const tv = { x: 290, y: tvY, w: tvW, h: bodyH };
    const screen = { x: tv.x + 20, y: tv.y + 24, w: tvW - 20 - 72, h: bodyH - 48 };
    const winH = Math.round(Phaser.Math.Clamp((tableY - top) * 0.42, 170, 250));
    const carpetY = Math.max(top + 6, tvY - 240);
    this.L = {
      top, tableY, tv, screen, legs,
      win: { x: 584, y: top + 40, w: 112, h: winH },
      carpet: { x: tv.x - 26, y: carpetY, w: tvW + 52, h: tvY + bodyH * 0.55 - carpetY },
      candle: { x: 118, base: Math.round(tableY + th * 0.36) },
      glass: { x: 590, foot: Math.round(tableY + th * 0.56) },
      napkin: { x: 590, y: Math.round(tableY + th * 0.56) - 4 },
      paper: { x: 318, y: Math.round(tableY + th * 0.58) },
    };
    this.R = Math.floor(Math.min(screen.w, screen.h - 34) / 2) - 6;
    this.clockC = { x: screen.x + screen.w / 2, y: screen.y + 8 + this.R + 4 };
    this.flame = { x: this.L.candle.x, y: this.L.candle.base - 30 - art.CANDLE_H - 8 };
    this.glassRim = this.L.glass.foot + art.GLASS.rim;
    const p = this.L.paper;
    this.paperRect = { x: p.x - 118, y: p.y - 80, w: 232, h: 162 };
  }

  // ───────────────────────── room ─────────────────────────
  private buildRoom(): void {
    const L = this.L;
    const roomKey = `finale.room.${H}.${this.rows.top}`;
    art.paintRoom(this, roomKey, L);
    this.add.image(0, 0, roomKey).setOrigin(0, 0).setDepth(D.room);
    const skyKey = `finale.sky.${L.win.y}.${L.win.h}`;
    art.paintSky(this, skyKey, L.win);
    this.add.image(L.win.x, L.win.y, skyKey).setOrigin(0, 0).setDepth(D.sky);
    const win = L.win, fall = 46;
    const snow = this.add.particles(0, 0, 'dot', {
      x: { min: win.x + 4, max: win.x + win.w - 4 }, y: win.y + 4,
      speedY: { min: fall * 0.8, max: fall }, speedX: { min: -5, max: 5 },
      scale: { min: 0.1, max: 0.24 }, alpha: { min: 0.6, max: 0.95 },
      lifespan: ((win.h - 12) / fall) * 1000, frequency: 300, tint: 0xc9d8ec,
    }).setDepth(D.winSnow);
    snow.fastForward(6000);

    // the kid, standing behind the table on the right, watching the TV
    const ks = Phaser.Math.Clamp((L.tableY - L.top) / 620, 0.5, 0.7);
    this.kid = createKid(this, 646, L.tableY + 80, { scale: ks });
    this.kid.setDepth(D.kid);
    this.kid.lookAt(L.tv.x + L.tv.w / 2);
  }

  private treeItems() {
    const t = store.get().tree;
    const out = new Set<ReturnType<typeof itemFor>>();
    const orns = t.ornaments.length ? t.ornaments.map((o) => itemFor(o.itemId)) : FREE_ORNAMENTS.slice(0, 3);
    orns.forEach((i) => out.add(i));
    out.add(t.topper ? itemFor(t.topper) : DEFAULT_TOPPER);
    return [...out].filter((i): i is NonNullable<typeof i> => !!i);
  }

  /** The player's decorated tree (save.tree), small, on the left; the lights are always on at midnight. */
  private buildTree(): void {
    const L = this.L;
    const bottom = L.tableY - 16;
    const tipY = L.top + 62;
    const h = bottom - tipY;
    const w = Math.min(250, h * 0.72);
    const box: Box = { x0: 140 - w / 2, y0: tipY, w, h };
    const k = w / 560;
    const inside = silhouette(box);
    const tk = `finale.fir.${Math.round(w)}.${Math.round(h)}`;
    const R = paintTree(this, tk, box, bottom + 110);
    this.add.image(box.x0 + w / 2, box.y0 + h * 0.55, 'glow').setScale(w / 46, h / 44).setTint(0xffb860)
      .setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.treeGlow);
    this.add.image(R.x, R.y, tk).setOrigin(0, 0).setScale(1 / TREE_RES).setDepth(D.tree).setTint(0xd8d2d6);
    paintTreeSmall(this);

    const t = store.get().tree;
    if (t.tinsel.length || t.garland.length) {
      const sx = box.x0 - 30, sy = box.y0 - 10, sw = w + 60, sh = h + 60;
      paintTexture(this, `finale.strands.${Math.round(w)}`, sx, sy, sw, sh, 1.5, (c) => {
        t.tinsel.forEach((s, i) => drawTinsel(c, strandPts(s, box), inside, k * 1.3, 31 + i));
        t.garland.forEach((s, i) => drawBeads(c, strandPts(s, box), inside, k * 1.3, 7 + i));
      }, true);
      this.add.image(sx, sy, `finale.strands.${Math.round(w)}`).setOrigin(0, 0).setScale(1 / 1.5).setDepth(D.strands);
    }

    // electric garland: bulbs + glows, one tween drives a slow chase
    const lights: { dot: Img; glow: Img }[] = [];
    let n = 0;
    for (const row of lightRows()) {
      for (const p of row) {
        const q = fromNorm(box, p.x, p.y);
        if (!inside(q.x, q.y - 3)) continue;
        const col = BULB_COLORS[n++ % BULB_COLORS.length];
        const dot = this.add.image(q.x, q.y + 1, 'tree.bulb').setOrigin(0.5, 0.15).setScale(0.2).setTint(col)
          .setAngle(Phaser.Math.Between(-25, 25)).setDepth(D.bulbs);
        const glow = this.add.image(q.x, q.y + 4, 'glow').setTint(col).setBlendMode(Phaser.BlendModes.ADD).setScale(0.24).setDepth(D.bulbGlow);
        lights.push({ dot, glow });
      }
    }
    const st = { t: 0 };
    this.roomTweens.push(this.tweens.add({
      targets: st, t: Math.PI * 2, duration: 4200, repeat: -1,
      onUpdate: () => {
        if (this.view !== 'room') return;
        lights.forEach((l, i) => { const c = 0.5 + 0.5 * Math.sin(st.t * 2 - i * 0.7); l.glow.setAlpha(0.35 + 0.65 * c); l.dot.setAlpha(0.7 + 0.3 * c); });
      },
    }));

    // ornaments (the player's, or a few family ones if the tree was never decorated)
    const sc = 0.5 * k * 1.25;
    const orns = t.ornaments.length ? t.ornaments
      : [{ itemId: 'orn.ball_red', x: 0.36, y: 0.6 }, { itemId: 'orn.ball_gold', x: 0.64, y: 0.42 }, { itemId: 'orn.ball_blue', x: 0.5, y: 0.82 },
        { itemId: 'orn.ball_red', x: 0.62, y: 0.74 }, { itemId: 'orn.ball_gold', x: 0.3, y: 0.86 }, { itemId: 'orn.ball_blue', x: 0.44, y: 0.3 }];
    for (const o of orns) {
      const it = itemFor(o.itemId);
      if (!it || !this.textures.exists(it.texture)) continue;
      const p = fromNorm(box, o.x, o.y);
      const img = this.add.image(p.x, p.y, it.texture).setScale(sc).setDepth(D.orn);
      if (it.mount === 'hang') img.setOrigin(0.5, 0).setY(p.y + 3); else img.setOrigin(0.5, 1).setY(p.y + 2);
    }
    const top = t.topper ? itemFor(t.topper) : DEFAULT_TOPPER;
    if (top && this.textures.exists(top.texture)) {
      this.add.image(box.x0 + w / 2, box.y0 + 14 * k * 2, top.texture).setOrigin(0.5, 0.9).setScale(sc * 1.1).setDepth(D.orn + 0.5);
      this.add.image(box.x0 + w / 2, box.y0, 'glow').setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.7).setAlpha(0.6).setDepth(D.orn + 0.6);
    }
  }

  // ───────────────────────── TV + clock ─────────────────────────
  private buildTv(): void {
    const L = this.L;
    const tvKey = `finale.tv.${L.tv.y}.${L.tv.h}`;
    art.paintTv(this, tvKey, L);
    const R = art.tvArtRect(L);
    this.add.image(R.x, R.y, tvKey).setOrigin(0, 0).setScale(1 / 1.5).setDepth(D.tv);
    this.add.image(L.screen.x + L.screen.w / 2, L.screen.y + L.screen.h / 2, 'glow').setTint(0x8fb4ff)
      .setBlendMode(Phaser.BlendModes.ADD).setScale(4.2, 3.4).setAlpha(0.14).setDepth(D.tvGlow);

    const faceKey = `finale.face.${this.R}`;
    art.paintFace(this, faceKey, this.R);
    art.paintSmall(this, this.R);
    const { x, y } = this.clockC;
    this.add.image(x, y, faceKey).setScale(0.5).setDepth(D.face);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const len = i % 3 === 0 ? this.R * 0.2 : this.R * 0.14;
      const m = this.add.image(x + Math.sin(a) * this.R * (0.86 - len / this.R / 2), y - Math.cos(a) * this.R * (0.86 - len / this.R / 2), 'finale.mark')
        .setDisplaySize(i % 3 === 0 ? 8 : 6, len).setRotation(a).setTint(FOCAL.gold).setAlpha(0).setDepth(D.marks);
      this.marks.push(m);
    }
    const hand = (key: string, len: number, tail: number) =>
      this.add.image(x, y, key).setOrigin(0.5, len / (len + tail)).setScale(1 / 3).setDepth(D.hands);
    this.hands = [
      hand('finale.hand.h', Math.round(this.R * 0.5), 10),
      hand('finale.hand.m', Math.round(this.R * 0.74), 12),
      hand('finale.hand.s', Math.round(this.R * 0.84), 22),
    ];
    this.add.circle(x, y, 6, 0xd2a446).setDepth(D.hands + 0.1);
    this.add.circle(x, y, 2.5, 0x8a5a2c).setDepth(D.hands + 0.2);
    this.faceGlow = this.add.image(x, y, 'glow').setTint(0xffe2a0).setBlendMode(Phaser.BlendModes.ADD)
      .setScale((this.R * 3) / 128).setAlpha(0).setDepth(D.faceGlow);
    this.readout = this.add.text(x, L.screen.y + L.screen.h - 15, '', {
      fontFamily: FONT_UI, fontSize: '20px', fontStyle: 'bold', color: '#dfe8ff',
    }).setOrigin(0.5).setAlpha(0.9).setDepth(D.readout);

    if (this.mode === 'rehearsal') {
      this.badge = pill(this, this.rows.right - 100, this.rows.top + 38, this.tt('rehearsal'), undefined, { height: 56, fontSize: 24, width: 180 });
    }
    this.updateClock();
  }

  // ───────────────────────── table, candle, paper, glass ─────────────────────────
  private buildTable(): void {
    const L = this.L;
    const key = `finale.table.${H}`;
    art.paintTable(this, key, L);
    this.add.image(0, L.tableY, key).setOrigin(0, 0).setDepth(D.table);

    // candle flame + warm light
    this.candleGlow = this.add.image(this.flame.x, this.flame.y - 20, 'glow').setTint(0xffc06a).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(4.2).setAlpha(0.42).setDepth(D.light);
    this.flameImg = this.add.image(this.flame.x, this.flame.y + 2, 'finale.flame').setOrigin(0.5, 70 / 78).setScale(1 / 3).setDepth(D.flame);
    this.roomTweens.push(this.tweens.add({ targets: this.flameImg, scaleY: 1 / 3 * 1.12, scaleX: 1 / 3 * 0.94, duration: 260, yoyo: true, repeat: -1, ease: EASE.soft }));
    this.roomTweens.push(this.tweens.add({ targets: this.flameImg, angle: { from: -4, to: 4 }, duration: 900, yoyo: true, repeat: -1, ease: EASE.soft }));
    this.roomTweens.push(this.tweens.add({ targets: this.candleGlow, alpha: 0.32, scale: 4, duration: 420, yoyo: true, repeat: -1, ease: EASE.soft }));

    // paper + ink (a container so the ink travels with it)
    const p = L.paper;
    this.paperC = this.add.container(p.x, p.y).setDepth(D.paper).setAngle(-3);
    this.paperC.add(this.add.image(-125, -88, 'finale.paper').setOrigin(0, 0).setScale(0.5));
    this.ink = this.add.graphics();
    this.paperC.add(this.ink);
    this.pencilHome = { x: p.x + 150, y: p.y + 76, a: -78 };
    this.pencil = this.add.image(this.pencilHome.x, this.pencilHome.y, 'finale.pencil').setOrigin(0, 0.5).setScale(0.5)
      .setAngle(this.pencilHome.a).setDepth(D.pencil);

    // crystal glass with the sparkling drink
    art.paintGlass(this);
    const g = L.glass;
    this.glassC = this.add.container(g.x, g.foot).setDepth(D.glass);
    const ox = -60, oy = art.GLASS.rim - 16;
    this.liquid = this.add.graphics();
    this.glassFront = this.add.image(ox, oy, 'finale.glassFront').setOrigin(0, 0).setScale(0.5);
    this.glassC.add([this.add.image(ox, oy, 'finale.glassBack').setOrigin(0, 0).setScale(0.5), this.liquid]);
    for (let i = 0; i < 9; i++) {
      const img = this.add.image(0, 0, 'dot').setTint(0xfffbe8).setScale(0.07 + Math.random() * 0.06).setAlpha(0.8);
      this.glassC.add(img);
      const b = { img, v: 28 + Math.random() * 26 };
      this.resetBubble(b, true);
      this.bubbles.push(b);
    }
    this.glassC.add(this.glassFront);
    this.add.image(g.x - 18, this.glassRim + 40, 'spark').setScale(0.5).setTint(0xffffff).setAlpha(0.7).setDepth(D.glass + 1);
    this.drawLiquid();
  }

  private resetBubble(b: { img: Img; v: number }, anywhere = false): void {
    const t = anywhere ? Math.random() * this.level : 0.04;
    b.img.setPosition((Math.random() * 2 - 1) * art.glassHW(t) * 0.55, art.glassY(t));
  }

  private drawLiquid(): void {
    const lv = this.level;
    if (Math.abs(lv - this.drawnLevel) < 0.002) return;
    this.drawnLevel = lv;
    const g = this.liquid;
    g.clear();
    if (lv <= 0.03) return;
    const pts: Phaser.Math.Vector2[] = [];
    const n = 14;
    for (let i = 0; i <= n; i++) { const t = 0.02 + ((lv - 0.02) * i) / n; pts.push(new Phaser.Math.Vector2(-art.glassHW(t) + 3, art.glassY(t))); }
    for (let i = n; i >= 0; i--) { const t = 0.02 + ((lv - 0.02) * i) / n; pts.push(new Phaser.Math.Vector2(art.glassHW(t) - 3, art.glassY(t))); }
    g.fillStyle(0xf0bf4f, 0.88).fillPoints(pts, true);
    g.fillStyle(0xd99a32, 0.45).fillEllipse(0, art.glassY(0.06), art.glassHW(0.06) * 1.6, 10);
    g.fillStyle(0xffeaa6, 0.95).fillEllipse(0, art.glassY(lv), (art.glassHW(lv) - 3) * 2, 9);
    g.fillStyle(0xffffff, 0.35).fillRect(-art.glassHW(lv) + 8, art.glassY(lv) + 6, 5, Math.max(0, art.glassY(0.08) - art.glassY(lv) - 10));
  }

  // ───────────────────────── intro / countdown ─────────────────────────
  private buildIntro(): void {
    this.step = 'intro';
    this.say(this.mode === 'live' ? 'introLive' : 'introRehearsal');
    const L = this.L;
    this.startPill = pill(this, W / 2, Math.round(L.tableY + (H - L.tableY) * 0.2), this.tt('start'), () => this.startCountdown(),
      { fill: FOCAL.pine, alpha: 1, fontSize: 30 });
    this.tweens.add({ targets: this.startPill, scale: 1.05, duration: 900, yoyo: true, repeat: -1, ease: EASE.soft });
  }

  private startCountdown(): void {
    if (this.step !== 'intro') return;
    this.startPill?.destroy();
    this.startPill = undefined;
    this.counting = true;
    audio.stopMusic();
    this.sfx('tick', { volume: 0.4 });
    this.kid?.lookAt(this.L.tv.x + this.L.tv.w / 2);
    if (this.mode === 'live') {
      if (this.chime >= 12) { this.midnight = true; this.quality = 0.8; this.celebrate(); return; }
      if (this.chime >= 1) { this.startWriting(); return; }
      this.step = 'wait';
      const first = new Date(this.midnightTs - 11 * this.interval);
      this.say('waitLive', { t: T.formatClock(first) });
      return;
    }
    this.step = 'wait';
    this.say('preroll');
  }

  update(_t: number, dtMs: number): void {
    if (this.view !== 'room') return;
    const dt = Math.min(dtMs, 100);
    if (this.counting && this.mode === 'rehearsal') this.acc += dt;
    this.updateClock();
    this.updateChimes();
    this.updateGlass(dt / 1000);
  }

  /** ms until chime 12 (= midnight). Live: real clock; rehearsal: accumulated scene time. */
  private msLeft(): number {
    if (this.mode === 'live' || this.mode === 'after') return this.midnightTs - now().getTime();
    return this.total - this.acc;
  }

  private displayDate(): Date {
    if (this.mode !== 'rehearsal') return now();
    const left = Math.max(0, this.msLeft());
    const m = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();
    return new Date(m - (left / this.total) * REHEARSAL_SPAN_MS);
  }

  private updateClock(): void {
    const d = this.displayDate();
    const sec = this.mode === 'rehearsal' ? d.getSeconds() + d.getMilliseconds() / 1000 : d.getSeconds();
    const min = d.getMinutes() + sec / 60;
    const hr = (d.getHours() % 12) + min / 60;
    this.hands[0]?.setAngle(hr * 30);
    this.hands[1]?.setAngle(min * 6);
    this.hands[2]?.setAngle(sec * 6);
    const txt = T.formatClock(d) + (this.chime > 0 ? `   ·   ${this.chime} / 12` : '');
    if (this.readout && this.readout.text !== txt) this.readout.setText(txt);

    // soft ticking in the last seconds before the first chime
    const toFirst = T.msUntilChime(1, this.msLeft(), this.interval);
    const s = Math.ceil(toFirst / 1000);
    if (this.step === 'wait' && toFirst > 0 && toFirst < 10_000 && s !== this.lastTick) {
      this.lastTick = s;
      this.sfx('tick', { volume: 0.3 });
    }
  }

  private updateChimes(): void {
    const due = T.chimesDue(this.msLeft(), this.interval);
    if (due <= this.chime) return;
    while (this.chime < due) {
      this.chime++;
      this.onChime(this.chime, this.counting && this.chime === due);
    }
  }

  private onChime(k: number, loud: boolean): void {
    const m = this.marks[k % 12];
    if (m) {
      m.setAlpha(1);
      if (loud) { const sx = m.scaleX, sy = m.scaleY; m.setScale(sx * 1.6, sy * 1.3); this.tweens.add({ targets: m, scaleX: sx, scaleY: sy, duration: 400, ease: EASE.pop }); }
    }
    if (loud) {
      this.sfx('chime', { volume: 0.9 });
      this.faceGlow.setAlpha(0.95);
      this.tweens.add({ targets: this.faceGlow, alpha: 0, duration: Math.min(1800, this.interval * 0.8), ease: 'Sine.easeOut' });
      this.juice.floatText(this.clockC.x, this.L.tv.y - 20, String(k), FOCAL.gold);
    }
    if (k === 1 && this.step === 'wait') this.startWriting();
    if (k === 12) this.onMidnight();
  }

  private onMidnight(): void {
    this.midnight = true;
    this.juice.sparkle(this.clockC.x, this.clockC.y, FOCAL.gold, 16);
    if (this.step === 'drunk') { this.time.delayedCall(500, () => this.celebrate()); return; }
    if (this.step === 'intro' || this.step === 'celebrate') return;
    // late: never a failure — a soft line, then the step hint again
    const s = this.step;
    this.setHint(this.tt('lateChimes'));
    this.time.delayedCall(3800, () => { if (this.step === s && this.view === 'room') this.setHint(this.stepHint); });
  }

  private say(key: string, vars?: Record<string, string | number>): void {
    this.stepHint = this.tt(key, vars);
    this.setHint(this.stepHint);
  }

  // ───────────────────────── 1. write ─────────────────────────
  private startWriting(): void {
    this.step = 'write';
    this.say('write');
    this.kid?.lookAt(this.L.paper.x);
    this.juice.pop(this.paperC, 0.06);
    this.offs.push(drawPath(this, this.paperRect, () => this.strokeDone(), (pts) => this.strokeMove(pts), 4));
    // optional: tap a ready-made wish instead of drawing
    const y = Math.min(this.L.paper.y + 138, H - 64);
    const words = ['wish1', 'wish2', 'wish3'];
    const xs = [W / 2 - 205, W / 2, W / 2 + 205];
    words.forEach((w, i) => {
      const p = pill(this, xs[i], y, this.tt(w), () => this.writeWord(this.tt(w)), { height: 64, fontSize: 24, width: 190 });
      p.setAlpha(0).setY(y + 20);
      this.tweens.add({ targets: p, alpha: 1, y, duration: 300, delay: 200 + i * 90, ease: EASE.out });
      this.wordPills.push(p);
    });
  }

  private strokeMove(pts: Pt[]): void {
    if (this.step !== 'write') return;
    if (pts !== this.strokeRef) { this.strokeRef = pts; this.strokeDrawn = 0; this.foldTimer?.remove(); this.foldTimer = undefined; }
    const ox = this.paperC.x, oy = this.paperC.y;
    const rot = Phaser.Math.DegToRad(-this.paperC.angle);
    const loc = (p: Pt) => {
      const dx = p.x - ox, dy = p.y - oy;
      return { x: dx * Math.cos(rot) - dy * Math.sin(rot), y: dx * Math.sin(rot) + dy * Math.cos(rot) };
    };
    this.ink.lineStyle(4, 0x3d4256, 0.92);
    for (let i = Math.max(1, this.strokeDrawn); i < pts.length; i++) {
      const a = loc(pts[i - 1]), b = loc(pts[i]);
      this.ink.lineBetween(a.x, a.y, b.x, b.y);
      this.ink.fillStyle(0x3d4256, 0.92).fillCircle(b.x, b.y, 2);
      this.inkLen += Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.strokeDrawn = pts.length;
    const last = pts[pts.length - 1];
    this.tweens.killTweensOf(this.pencil);
    this.pencil.setPosition(last.x, last.y).setAngle(-50).setDepth(D.pencil + 100);
    if (this.time.now - this.scratchAt > 110) { this.scratchAt = this.time.now; this.sfx('scrape', { volume: 0.12, pitch: 1.8 }); }
  }

  private strokeDone(): void {
    if (this.step !== 'write') return;
    this.strokeRef = null;
    this.restPencil();
    if (this.inkLen >= 110) this.scheduleFold(900);
  }

  private writeWord(word: string): void {
    if (this.step !== 'write') return;
    const txt = this.add.text(-10, -6, word, {
      fontFamily: FONT_TITLE, fontSize: word.length > 10 ? '40px' : '48px', color: '#3d4256',
    }).setOrigin(0.5).setAngle(-4).setAlpha(0);
    this.paperC.add(txt);
    this.tweens.add({ targets: txt, alpha: 0.92, duration: 600, ease: EASE.out });
    this.inkLen += 200;
    this.sfx('scrape', { volume: 0.12, pitch: 1.8 });
    this.tweens.add({
      targets: this.pencil, x: { from: this.L.paper.x - 80, to: this.L.paper.x + 70 }, y: this.L.paper.y + 4, angle: -50,
      duration: 600, ease: 'Sine.easeInOut', onComplete: () => this.restPencil(),
    });
    this.scheduleFold(1000);
  }

  private restPencil(): void {
    const h = this.pencilHome;
    this.tweens.add({ targets: this.pencil, x: h.x, y: h.y, angle: h.a, duration: 380, ease: EASE.out, onComplete: () => this.pencil.setDepth(D.pencil) });
  }

  private scheduleFold(ms: number): void {
    this.foldTimer?.remove();
    this.foldTimer = this.time.delayedCall(ms, () => this.fold());
  }

  private fold(): void {
    if (this.step !== 'write') return;
    this.step = 'fold';
    this.offs.forEach((f) => f());
    this.offs = [];
    this.wordPills.forEach((p) => this.tweens.add({ targets: p, alpha: 0, y: p.y + 20, duration: 220, onComplete: () => p.destroy() }));
    this.wordPills = [];
    this.sfx('paper', { volume: 0.7 });
    this.kid?.wave();
    const { x, y } = this.paperC;
    this.tweens.add({
      targets: this.paperC, scaleX: 0.45, scaleY: 0.08, angle: 8, duration: 280, ease: 'Sine.easeIn',
      onComplete: () => {
        this.paperC.setVisible(false);
        const note = this.add.image(x, y, 'finale.note').setScale(0.5 * 0.4).setDepth(D.note).setAngle(-6);
        this.note = note;
        this.tweens.add({
          targets: note, scale: 0.5 * 1.05, duration: 320, ease: EASE.pop,
          onComplete: () => {
            note.setScale(0.5);
            this.step = 'burn';
            this.say('burn');
            this.kid?.lookAt(this.flame.x);
            note.setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(-20, -20, 296, 236), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
            makeDraggable(this, note, {
              liftY: LIFT,
              onPick: () => this.sfx('paper', { volume: 0.4, pitch: 1.2 }),
              onMove: (nx, ny) => this.candleGlow.setAlpha(Phaser.Math.Distance.Between(nx, ny, this.flame.x, this.flame.y) < 140 ? 0.6 : 0.4),
              onDrop: (nx, ny) => {
                const ok = this.step === 'burn' && Phaser.Math.Distance.Between(nx, ny, this.flame.x, this.flame.y - 30) < 130;
                if (ok) this.burn(); else { this.sfx('wrong', { volume: 0.5 }); this.juice.wobble(this.flameImg, 10); }
                return ok;
              },
            });
          },
        });
      },
    });
  }

  // ───────────────────────── 2. burn ─────────────────────────
  private burn(): void {
    const note = this.note;
    if (!note) return;
    this.step = 'burning';
    this.say('burning');
    note.disableInteractive();
    this.input.setDraggable(note, false);
    const fx = this.flame.x, top = this.flame.y - 60;
    this.tweens.add({ targets: note, x: fx + 10, y: top - 24, angle: -22, duration: 220, ease: EASE.out, onComplete: () => this.burnUp(note) });
  }

  private burnUp(note: Img): void {
    this.sfx('fire', { volume: 0.8 });
    this.sfx('paper', { volume: 0.5, pitch: 0.8 });
    const fire = this.add.particles(0, 0, 'dot', {
      x: { min: -24, max: 24 }, y: { min: -6, max: 22 },
      speedY: { min: -150, max: -60 }, speedX: { min: -16, max: 16 },
      scale: { start: 0.75, end: 0.05 }, alpha: { start: 0.95, end: 0 },
      lifespan: { min: 300, max: 650 }, frequency: 14, tint: [0xffe08a, 0xffa64a, 0xff7a3a], blendMode: 'ADD',
    }).setDepth(D.fire);
    fire.startFollow(note);
    const embers = this.add.particles(0, 0, 'spark', {
      x: { min: -20, max: 20 }, speedY: { min: -200, max: -90 }, speedX: { min: -30, max: 30 },
      scale: { start: 0.32, end: 0 }, lifespan: 900, frequency: 80, tint: [0xffd27a, 0xff9a3c], blendMode: 'ADD',
    }).setDepth(D.fire);
    embers.startFollow(note);
    const glow = this.add.image(note.x, note.y, 'glow').setTint(0xff9a3c).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6).setAlpha(0.8).setDepth(D.fire - 1);
    const st = { t: 0 };
    let crackles = 0;
    this.tweens.add({
      targets: st, t: 1, duration: 2300, ease: 'Sine.easeIn',
      onUpdate: () => {
        const t = st.t;
        note.setScale(0.5 * (1 - 0.72 * t));
        note.setTint(lerpColor(0xffffff, 0x3a2a22, Math.min(1, t * 1.25)));
        note.setAngle(-22 + Math.sin(t * 22) * 4);
        note.y -= 0.15;
        glow.setPosition(note.x, note.y + 8).setScale(1.6 + Math.sin(t * 30) * 0.15);
        if (t > crackles * 0.3 + 0.15) { crackles++; this.sfx('crackle', { volume: 0.5 }); }
      },
      onComplete: () => {
        fire.stop(); embers.stop();
        this.time.delayedCall(800, () => { fire.destroy(); embers.destroy(); });
        this.tweens.add({ targets: glow, alpha: 0, duration: 400, onComplete: () => glow.destroy() });
        const smoke = this.add.particles(note.x, note.y, 'dot', {
          speedY: { min: -60, max: -30 }, speedX: { min: -12, max: 12 }, scale: { start: 0.5, end: 1.3 },
          alpha: { start: 0.28, end: 0 }, lifespan: 1600, frequency: 90, tint: 0x9a96a0,
        }).setDepth(D.fire);
        this.time.delayedCall(900, () => smoke.stop());
        this.time.delayedCall(2600, () => smoke.destroy());
        this.juice.sparkle(note.x, note.y, 0xffb35e, 8);
        this.makeAsh(note.x, note.y);
        note.destroy();
        this.note = undefined;
      },
    });
  }

  private makeAsh(x: number, y: number): void {
    const ash = this.add.image(x, y, 'finale.ash').setScale(0.3).setDepth(D.ash);
    this.ash = ash;
    const restX = this.L.candle.x + 46, restY = this.L.candle.base - 2;
    this.tweens.add({ targets: ash, scale: 0.5, duration: 300, ease: EASE.out });
    this.tweens.add({
      targets: ash, x: restX, y: restY, angle: 12, duration: 650, ease: 'Quad.easeIn',
      onComplete: () => {
        this.juice.puff(restX, restY + 6, 0x8a8790, 6);
        this.sfx('thud', { volume: 0.25, pitch: 1.6 });
        this.juice.squash(ash, 0.08);
        this.step = 'drop';
        this.say('drop');
        this.kid?.lookAt(this.L.glass.x + 100);
        ash.setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(-50, -70, 292, 272), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
        makeDraggable(this, ash, {
          liftY: LIFT,
          onPick: () => this.sfx('pop', { volume: 0.3, pitch: 1.5 }),
          onDrop: (ax, ay) => {
            const ok = this.step === 'drop' && Math.abs(ax - this.L.glass.x) < 95 && ay > this.glassRim - 120 && ay < this.glassRim + 150;
            if (ok) this.dropAsh(); else { this.sfx('wrong', { volume: 0.5 }); this.juice.wobble(this.glassC, 5); }
            return ok;
          },
        });
      },
    });
  }

  // ───────────────────────── 3. drop ─────────────────────────
  private dropAsh(): void {
    const ash = this.ash;
    if (!ash) return;
    this.step = 'fizz';
    ash.disableInteractive();
    this.input.setDraggable(ash, false);
    this.juice.arcTo(ash, this.L.glass.x, this.glassRim - 6, 60, 380, () => {
      this.sfx('clink', { volume: 0.4, pitch: 1.4 });
      this.sfx('fizz', { volume: 0.25, pitch: 1.8 });
      this.sfx('sparkle', { volume: 0.7 });
      // move the ash into the glass (between the drink and the crystal front)
      ash.setPosition(0, art.GLASS.rim + 6).setScale(0.36).setAngle(0);
      this.glassC.addAt(ash, this.glassC.getIndex(this.glassFront));
      this.tweens.add({ targets: ash, y: art.glassY(this.level) + 3, duration: 500, ease: 'Sine.easeOut' });
      this.fizzBoost = 1;
      const fizz = this.add.particles(this.L.glass.x, this.glassRim + 8, 'dot', {
        x: { min: -30, max: 30 }, speedY: { min: -140, max: -50 }, speedX: { min: -30, max: 30 },
        scale: { start: 0.22, end: 0 }, alpha: { start: 0.95, end: 0 }, lifespan: { min: 400, max: 800 },
        gravityY: 120, tint: [0xfff3c0, 0xffffff], emitting: false,
      }).setDepth(D.glass + 2);
      fizz.explode(28);
      this.time.delayedCall(250, () => fizz.explode(18));
      this.time.delayedCall(1200, () => fizz.destroy());
      this.time.delayedCall(700, () => this.startDrink());
    });
  }

  // ───────────────────────── 4. drink ─────────────────────────
  private startDrink(): void {
    if (this.step !== 'fizz') return;
    this.step = 'drink';
    this.say('drink');
    this.juice.pop(this.glassC, 0.05);
    const z = { x: this.L.glass.x - 80, y: this.glassRim - 30, w: 160, h: this.L.glass.foot - this.glassRim + 40 };
    this.offs.push(hold(this, z, (held, down) => {
      if (this.step !== 'drink') return;
      this.drinkProgress = Math.min(1, held / DRINK_S);
      this.tiltTarget = down ? 1 : 0;
      if (down && held - this.lastGulp > 0.5) { this.lastGulp = held; this.sfx('gulp', { volume: 0.7 }); }
      if (this.drinkProgress >= 1) { this.drunk(); return; }
      if (!down) this.setHint(this.tt('sip'));
    }));
  }

  private updateGlass(dt: number): void {
    if (!this.glassC) return;
    this.tilt += (this.tiltTarget - this.tilt) * Math.min(1, dt * 7);
    const g = this.L.glass;
    this.glassC.setAngle(-30 * this.tilt).setPosition(g.x - 14 * this.tilt, g.foot - 46 * this.tilt);
    if (this.step === 'drink' || this.step === 'drunk') {
      this.level = LEVEL0 * (1 - this.drinkProgress);
      this.drawLiquid();
      if (this.ash && this.ash.parentContainer === this.glassC) this.ash.y = Math.min(art.glassY(0.05), art.glassY(this.level) + 3);
    }
    this.fizzBoost = Math.max(0, this.fizzBoost - dt * 0.25);
    const surf = art.glassY(this.level);
    for (const b of this.bubbles) {
      b.img.y -= b.v * (1 + this.fizzBoost * 3) * dt;
      b.img.setVisible(this.level > 0.06);
      if (b.img.y < surf + 4) this.resetBubble(b);
    }
  }

  private drunk(): void {
    if (this.drunkDone) return;
    this.drunkDone = true;
    this.step = 'drunk';
    this.offs.forEach((f) => f());
    this.offs = [];
    this.tiltTarget = 0;
    this.drinkProgress = 1;
    this.sfx('magic', { volume: 0.8 });
    this.juice.sparkle(this.L.glass.x, this.glassRim, FOCAL.gold, 14);
    const left = this.msLeft();
    this.quality = T.qualityFor(this.midnight ? -left : -left);
    if (!this.midnight) {
      this.say('inTime');
      this.kid?.wave();
      this.kid?.lookAt(this.L.tv.x + this.L.tv.w / 2);
    } else {
      this.say('lateDone');
      this.time.delayedCall(1600, () => this.celebrate());
    }
  }

  // ───────────────────────── 5. midnight! ─────────────────────────
  private celebrate(): void {
    if (this.step === 'celebrate' || this.view !== 'room') return;
    this.step = 'celebrate';
    this.offs.forEach((f) => f());
    this.offs = [];
    audio.playMusic('finale');
    this.say('happy');
    this.kid?.lookAt(this.L.win.x);
    this.kid?.cheer();
    this.titleText = this.add.text(W / 2, this.L.tv.y - 40, this.tt('happy'), {
      fontFamily: FONT_TITLE, fontSize: '84px', color: hex(FOCAL.gold),
      stroke: hex(0x3a2418), strokeThickness: 8, shadow: { offsetX: 0, offsetY: 4, color: 'rgba(0,0,0,0.45)', blur: 10, fill: true },
    }).setOrigin(0.5).setDepth(2100).setScale(0.4).setAlpha(0);
    this.tweens.add({ targets: this.titleText, scale: 1, alpha: 1, duration: 600, ease: EASE.pop });
    this.juice.sparkle(W / 2, this.L.tv.y - 40, FOCAL.gold, 18);
    // first fireworks, seen through the window
    const win = this.L.win;
    for (let i = 0; i < 7; i++) {
      this.time.delayedCall(250 + i * 420, () => {
        if (this.view !== 'room') return;
        const x = win.x + 22 + Math.random() * (win.w - 44), y = win.y + 26 + Math.random() * (win.h * 0.5);
        burst(this, x, y, FW_COLORS[i % FW_COLORS.length], D.winFx, true);
        this.sfx('firework', { volume: 0.3, pitch: 1.2 });
      });
    }
    this.time.delayedCall(3600, () => this.toSky());
  }

  private toSky(): void {
    if (this.view !== 'room') return;
    const cam = this.cameras.main;
    cam.resetFX();
    cam.fadeOut(600, 10, 12, 30);
    cam.once('camerafadeoutcomplete', () => {
      this.view = 'sky';
      this.roomTweens.forEach((t) => t.remove());
      this.roomTweens = [];
      this.badge?.destroy();
      this.titleText?.destroy();
      for (const o of [...this.children.list]) {
        if ((o as unknown as { depth: number }).depth >= 2000) continue;
        this.tweens.killTweensOf(o);
        o.destroy();
      }
      this.kid = undefined;
      this.buildSky();
      cam.fadeIn(700, 10, 12, 30);
    });
  }

  // ───────────────────────── 6. fireworks ─────────────────────────
  private buildSky(): void {
    this.view = 'sky';
    this.step = 'fireworks';
    this.midnight = true;
    audio.playMusic('finale');
    addBackdrop(this, { kind: 'outdoor', phase: 'night', horizon: 0.3, weather: 'calm' });
    const groundY = Math.round(H * 0.84);
    addGroundSnow(this, groundY, { depth: 400 });
    this.kid = createKid(this, 120, H - 40, { scale: Phaser.Math.Clamp(H / 1700, 0.65, 0.95) });
    this.kid.setDepth(500).lookAt(W);
    this.kid.cheer();
    this.time.addEvent({ delay: 3400, loop: true, callback: () => this.kid?.cheer() });

    this.say('more');
    this.titleText = this.add.text(W / 2, this.rows.top + 250, this.tt('happy'), {
      fontFamily: FONT_TITLE, fontSize: '92px', color: hex(FOCAL.gold),
      stroke: hex(0x1a1f40), strokeThickness: 8, shadow: { offsetX: 0, offsetY: 4, color: 'rgba(0,0,0,0.45)', blur: 12, fill: true },
    }).setOrigin(0.5).setDepth(2100).setScale(0.5).setAlpha(0);
    this.tweens.add({ targets: this.titleText, scale: 1, alpha: 1, duration: 700, ease: EASE.pop, delay: 300 });
    this.tweens.add({ targets: this.titleText, y: this.titleText.y - 8, duration: 1800, yoyo: true, repeat: -1, ease: EASE.soft, delay: 1000 });

    const launch = (x?: number, y?: number) => {
      const tx = x ?? Phaser.Math.Between(110, W - 110);
      const ty = y ?? Phaser.Math.Between(Math.round(H * 0.24), Math.round(H * 0.52));
      const x0 = Phaser.Math.Clamp(tx + Phaser.Math.Between(-80, 80), 60, W - 60);
      rocket(this, x0, groundY + 10, tx, ty, Phaser.Utils.Array.GetRandom(FW_COLORS), 300);
    };
    [0, 350, 700].forEach((ms, i) => this.time.delayedCall(400 + ms, () => launch(W * (0.25 + i * 0.25), H * (0.3 + (i % 2) * 0.1))));
    let autoN = 0;
    this.time.addEvent({ delay: 1150, loop: true, callback: () => {
      if (this.step !== 'fireworks' && this.step !== 'done') return;
      launch();
      // every third salvo is a pair, so the sky stays full without a frantic rhythm
      if (++autoN % 3 === 0) this.time.delayedCall(260, () => launch());
    } });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.view !== 'sky' || this.step !== 'fireworks') return;
      if (p.y > groundY - 40 || p.y < this.rows.top + 90) return;
      launch(p.x, p.y);
    });

    this.time.delayedCall(2600, () => {
      if (this.step !== 'fireworks') return;
      this.continuePill = pill(this, W / 2 + 110, this.rows.bottom - 10, this.tt('continue'), () => this.finish(), { fill: FOCAL.pine, alpha: 1, width: 300 });
      this.continuePill.setAlpha(0);
      this.tweens.add({ targets: this.continuePill, alpha: 1, duration: 400 });
    });
  }

  private finish(): void {
    if (this.step !== 'fireworks') return;
    this.step = 'done';
    this.continuePill?.destroy();
    this.complete({ quality: this.quality });
  }

  // ───────────────────────── tests ─────────────────────────
  private expose(): void {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const s = this;
    const pos = (o?: { x: number; y: number }) => (o ? { x: Math.round(o.x), y: Math.round(o.y) } : null);
    (window as unknown as Record<string, unknown>).__finale = {
      get step() { return s.step; },
      get chime() { return s.chime; },
      get mode() { return s.mode; },
      get done() { return s.drunkDone; },
      get view() { return s.view; },
      get quality() { return s.quality; },
      get stars() { return T.starsFor(s.quality); },
      get interval() { return s.interval; },
      get counting() { return s.counting; },
      get msToChime12() { return Math.round(s.msLeft()); },
      get msToChime1() { return Math.round(T.msUntilChime(1, s.msLeft(), s.interval)); },
      get msToMidnight() { return s.mode === 'rehearsal' ? null : s.midnightTs - now().getTime(); },
      get clock() { return s.view === 'room' ? T.formatClock(s.displayDate()) : null; },
      targets() {
        return {
          lift: LIFT,
          start: pos(s.startPill),
          paper: s.paperRect ? { ...s.paperRect } : null,
          words: s.wordPills.map((p) => pos(p)),
          note: pos(s.note),
          flame: pos(s.flame),
          ash: pos(s.ash && !s.ash.parentContainer ? s.ash : undefined),
          glass: s.L ? { x: s.L.glass.x, y: Math.round((s.glassRim + s.L.glass.foot) / 2), rim: s.glassRim } : null,
          continue: pos(s.continuePill),
        };
      },
    };
  }
}
