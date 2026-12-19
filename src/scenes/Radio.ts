import Phaser from 'phaser';
import { audio } from '../core/audio';
import { phase as clockPhase, type DayPhase } from '../core/clock';
import { markSceneReady } from '../core/debug';
import { applyCinematicLook, glowSpot, paintFinish, paintMasked } from '../core/look';
import { uiRows } from '../core/layout';
import { EASE, FOCAL, FONT_UI, H, W, hex, lerpColor } from '../core/style';
import { fadeIn, fadeTo, pill, title, type Pill } from '../core/ui';
import { RADIOLA, RH, RW, drawArm, makeRadioTextures } from '../radio/art';
import type { BuiltinTrack } from '../radio/builtin';
import { isBuiltin, radio, type RadioEvent, type RadioTrack } from '../radio/player';
import { emptyText, songCount, tt } from '../radio/strings';
import { rrect, shade, type G } from './hub/paint';

/**
 * RADIO — a cozy close-up of the радиола: built-in New Year melodies + the player's own songs as one playlist.
 *   - spinning record, tone arm that swings in (and creeps inward with the song), warm dial with a pointer that
 *     follows the song, a little VU needle, notes floating up while it plays
 *   - prev / play-pause / next, shuffle, volume (or a hint on iPhone, where only the side buttons work)
 *   - scrollable playlist in two sections, «Новогодние мелодии» (built in: can be hidden, never deleted) and
 *     «Мои песни»: tap = play; «Править» shows Скрыть/Показать for melodies and ↑ ↓ ✕ for own songs;
 *     long-press on an own song = remove (with confirm). «Настраиваю…» on the record while a melody renders.
 *   - «＋ Добавить песни» opens the file picker (iOS Files / Android Downloads; a hidden <input type=file>, clicked
 *     inside the tap)
 * Music keeps playing when leaving (the player lives in src/radio/player.ts, not in this scene).
 */

const ROW_H = 92;
const HEAD_H = 64;
const HINT_H = 118;
const LIST_X0 = 36, LIST_X1 = W - 36;
const FILE_INPUT_ID = 'radio-file';

interface Lo {
  topY: number; s: number; rx: number; ry: number; floorY: number;
  nowY: number; artistY: number; ctrlY: number; volY: number;
  listTop: number; listBottom: number; bottomY: number;
}

/** A list item: a song row, a section heading or the "add your songs" hint. y = top within the list. */
interface Row { track?: RadioTrack; c: Phaser.GameObjects.Container; y: number; h: number; mineIdx?: number }

interface IconBtn { c: Phaser.GameObjects.Container; bg: G; icon: G; r: number }

function layout(rows: ReturnType<typeof uiRows>): Lo {
  const topY = rows.top + 38;
  const s = Phaser.Math.Clamp(0.68 + ((H - 1100) / 600) * 0.32, 0.68, 1);
  const ry = topY + 50;
  const floorY = Math.round(ry + RH * s - 8);
  const nowY = floorY + 36;
  const artistY = nowY + 32;
  const ctrlY = artistY + 76;
  const volY = ctrlY + 98;
  const listTop = volY + 54;
  const listBottom = rows.bottom - 66;
  return { topY, s, rx: Math.round(W / 2 - (RW * s) / 2), ry, floorY, nowY, artistY, ctrlY, volY, listTop, listBottom, bottomY: rows.bottom };
}

/** Plane angle (deg) of the tone arm so its stylus sits at `rho` (record-plane units) from the record center. */
function armAngleFor(rho: number): number {
  const R = RADIOLA.record, A = RADIOLA.arm;
  const px = A.x - R.x, py = (A.y - R.y) / R.k;
  const dist = (deg: number) => { const a = Phaser.Math.DegToRad(deg); return Math.hypot(px + Math.cos(a) * A.len, py + Math.sin(a) * A.len); };
  let lo = 100, hi = 158;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (dist(mid) > rho) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
const ARM_REST = 100;

export default class Radio extends Phaser.Scene {
  private Lo!: Lo;
  private ph: DayPhase = 'day';
  private record!: Phaser.GameObjects.Image;
  private arm!: G;
  private armDeg = ARM_REST;
  private spin = 0;
  private dialGlow!: Phaser.GameObjects.Image;
  private dialLit!: G;
  private pointer!: Phaser.GameObjects.Image;
  private needle!: G;
  private vu = 0;
  private vuTarget = 0;
  private vuNext = 0;
  private noteAt = 0;
  private playBtn!: IconBtn;
  private shuffleBtn!: Pill;
  private nowText!: Phaser.GameObjects.Text;
  private tuneText!: Phaser.GameObjects.Text;
  private artistText!: Phaser.GameObjects.Text;
  private controls: Phaser.GameObjects.Container[] = [];
  private list!: Phaser.GameObjects.Container;
  private rows: Row[] = [];
  private emptyBox?: Phaser.GameObjects.Container;
  private addPill!: Pill;
  private editPill!: Pill;
  private toastC?: Phaser.GameObjects.Container;
  private editMode = false;
  private importing = false;
  private lastMsg = 0;
  // scrolling
  private scrollY = 0;
  private maxScroll = 0;
  private vel = 0;
  private drag?: { startY: number; startScroll: number; moved: boolean; lastY: number; lastT: number; long?: Phaser.Time.TimerEvent; fired?: boolean };

  constructor() { super('radio'); }

  create(): void {
    this.editMode = false;
    this.importing = false;
    this.rows = [];
    this.controls = [];
    this.emptyBox = undefined;
    this.toastC = undefined;
    this.drag = undefined;
    this.vel = 0;
    this.scrollY = 0;
    this.armDeg = radio.playing ? armAngleFor(116) : ARM_REST;
    this.lastMsg = radio.message.n;
    fadeIn(this);
    makeRadioTextures(this);
    const rows = uiRows(this.game);
    const Lo = (this.Lo = layout(rows));
    this.ph = clockPhase();

    // ---- room (baked) + covers so the scrolling list slides "under" the room above and below it
    const bgKey = this.bakeRoom();
    this.add.image(0, 0, bgKey).setOrigin(0).setDepth(-10);
    this.add.image(0, 0, bgKey).setOrigin(0).setDepth(1500).setCrop(0, 0, W, Lo.listTop);
    this.add.image(0, 0, bgKey).setOrigin(0).setDepth(1500).setCrop(0, Lo.listBottom, W, H - Lo.listBottom);
    this.baubles();
    if (this.ph === 'night' || this.ph === 'dusk') {
      // the evening lamp: a big soft warm pool of light around the radiola
      this.add.image(W / 2, Lo.ry + RH * Lo.s * 0.45, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(6.5, 4.6).setAlpha(this.ph === 'night' ? 0.26 : 0.18).setDepth(1520);
    }

    // ---- the радиола
    this.buildRadiola();
    // «Настраиваю…» on the record while a built-in melody is being rendered
    const [tcx, tcy] = this.P(RADIOLA.record.x, RADIOLA.record.y);
    this.tuneText = this.add.text(tcx, tcy, tt('preparing'), {
      fontFamily: FONT_UI, fontSize: '26px', fontStyle: 'bold', color: hex(FOCAL.cream), backgroundColor: 'rgba(40,24,30,0.72)', padding: { x: 14, y: 6 },
    }).setOrigin(0.5).setDepth(1610).setVisible(false);
    this.tweens.add({ targets: this.tuneText, alpha: { from: 1, to: 0.55 }, duration: 700, yoyo: true, repeat: -1, ease: EASE.soft });

    // ---- top bar
    pill(this, rows.left + 46, Lo.topY, '', () => this.leave(), { icon: '←', width: 92 });
    title(this, W / 2, Lo.topY, tt('title'), 60).setDepth(2000).setColor(hex(0x6a3a22))
      .setShadow(0, 2, 'rgba(255,240,220,0.6)', 2, false, true);

    // ---- now playing + controls
    this.nowText = this.add.text(W / 2, Lo.nowY, '', { fontFamily: FONT_UI, fontSize: '30px', fontStyle: 'bold', color: hex(FOCAL.snow), shadow: { offsetX: 0, offsetY: 2, color: 'rgba(0,0,0,0.35)', blur: 4, fill: true } }).setOrigin(0.5).setDepth(1700);
    this.artistText = this.add.text(W / 2, Lo.artistY, '', { fontFamily: FONT_UI, fontSize: '23px', color: hex(FOCAL.cream), shadow: { offsetX: 0, offsetY: 2, color: 'rgba(0,0,0,0.35)', blur: 4, fill: true } }).setOrigin(0.5).setDepth(1700).setAlpha(0.85);
    this.buildControls();

    // ---- playlist
    this.list = this.add.container(0, Lo.listTop).setDepth(1000);
    this.addPill = pill(this, W / 2, Lo.bottomY, tt('add'), () => this.pickFiles(), { width: 420 });
    this.editPill = pill(this, W - 112, Lo.bottomY, tt('edit'), () => this.toggleEdit(), { width: 170, fontSize: 26 });
    this.wireScrolling();
    this.wireFileInput();

    const off = radio.subscribe((ev) => this.onRadio(ev));
    this.events.once('shutdown', () => {
      off();
      const el = document.getElementById(FILE_INPUT_ID) as HTMLInputElement | null;
      if (el) el.onchange = null;
      // the room texture is per screen height / phase / layout: cheap to rebake, ~4.5 MB to keep
      if (this.textures.exists(bgKey)) this.textures.remove(bgKey);
    });

    this.refresh(true);
    this.ensureCurrentVisible();
    radio.warm();
    if (!radio.loaded) void radio.ready.then(() => { if (this.sys.isActive()) { this.refresh(true); this.ensureCurrentVisible(); } });
    applyCinematicLook(this, { grain: 0.2 });
    markSceneReady('radio');
  }

  // ================================================================== room
  private bakeRoom(): string {
    const Lo = this.Lo, ph = this.ph;
    const key = `radio.bg.${H}.${ph}.${Lo.listTop}.${Lo.listBottom}`;
    if (this.textures.exists(key)) return key;
    const night = ph === 'night' || ph === 'dusk';
    // evening: a lamp-lit room (warm and a bit darker), never grey
    const dim = (c: number) => (ph === 'night' ? lerpColor(c, 0x4a2a2a, 0.5) : ph === 'dusk' ? lerpColor(c, 0x6a4040, 0.3) : ph === 'dawn' ? lerpColor(c, 0x8a6070, 0.1) : c);
    const wall = dim(0xf1dcc0), stripe = dim(0xe8cba8), dot = dim(0xd99a7a);
    const g = this.make.graphics({}, false);
    // wallpaper: soft stripes + little dots (like the hub's tree room)
    g.fillStyle(wall, 1).fillRect(0, 0, W, Lo.floorY);
    for (let x = 0; x < W; x += 48) { g.fillStyle(stripe, 1); g.fillRect(x + 18, 0, 12, Lo.floorY); }
    g.fillStyle(dot, 0.7);
    for (let y = 30, r = 0; y < Lo.floorY - 20; y += 52, r++) for (let x = (r % 2) * 24; x < W; x += 48) g.fillCircle(x + 0.5, y, 3);
    // skirting board + wooden floor
    const plank = dim(0xb98255), plankD = shade(plank, 0.18);
    g.fillStyle(plank, 1).fillRect(0, Lo.floorY, W, H - Lo.floorY);
    for (let y = Lo.floorY + 52, r = 0; y < H + 52; y += 52, r++) {
      g.fillStyle(plankD, 0.55).fillRect(0, y, W, 3);
      g.fillStyle(plankD, 0.3);
      for (let x = ((r * 197) % 420) + 90; x < W; x += 460) g.fillRect(x, y - 49, 3, 49);
      g.fillStyle(0xffffff, 0.05).fillRect(0, y - 49, W, 6);
    }
    rrect(g, 0, Lo.floorY - 14, W, 22, 4, dim(0x8e5a38));
    rrect(g, 0, Lo.floorY - 14, W, 6, 3, dim(0xa8744f));
    // rug under the radiola
    const rx = W / 2, ry = Lo.floorY + 8, rw = RW * Lo.s + 120;
    g.fillStyle(dim(FOCAL.cream), 1).fillEllipse(rx, ry, rw, 34);
    g.fillStyle(dim(0xc23c48), 1).fillEllipse(rx, ry, rw - 16, 24);
    g.fillStyle(dim(FOCAL.gold), 0.9).fillEllipse(rx, ry, rw * 0.4, 7);
    // soft shadow under the cabinet
    g.fillStyle(0x000000, 0.16).fillEllipse(rx, Lo.floorY + 2, RW * Lo.s * 0.86, 16);
    // playlist panel (its rounded ends sit on the covers, the middle under the scrolling rows)
    g.fillStyle(FOCAL.ink, night ? 0.62 : 0.55);
    g.fillRoundedRect(LIST_X0 - 12, Lo.listTop - 14, LIST_X1 - LIST_X0 + 24, Lo.listBottom - Lo.listTop + 28, 30);
    g.generateTexture(key, W, H);
    g.destroy();
    // painterly finish (look.ts): warm relief, lamp pools, brush grain
    const src = this.textures.get(key).getSourceImage();
    if (src instanceof HTMLCanvasElement) {
      const ctx = src.getContext('2d', { willReadFrequently: true })!;
      paintFinish(ctx, src.width, src.height, {
        relief: { hi: 0.2, lo: 0.26, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 48, grain: 0.035 },
        gradient: { stops: [[0, 'rgb(230,204,196)'], [0.4, '#fff'], [1, 'rgb(226,196,176)']], angle: 90 },
        brush: 0.05, seed: 31,
        extra: (c, cw, ch) => paintMasked(c, cw, ch, 'source-over', (m) => {
          glowSpot(m, W / 2, Lo.ry + RH * Lo.s * 0.4, 460, 0xff9a2a, night ? 0.3 : 0.14);
          glowSpot(m, W / 2, Lo.floorY, 400, 0xffc070, 0.16);
        }),
      });
      (this.textures.get(key) as Phaser.Textures.CanvasTexture).refresh();
    }
    return key;
  }

  /** Two glass ornaments hanging from the ceiling at the sides, gently swaying (idle life). */
  private baubles(): void {
    const cols = [FOCAL.ornamentRed, 0x56b6e0];
    [[44, 0.55], [W - 44, 0.75]].forEach(([x, f], i) => {
      const len = (this.Lo.floorY - 120) * f;
      const c = this.add.container(x, 0).setDepth(1550);
      const str = this.add.rectangle(0, 0, 2, len, 0x9c8a70).setOrigin(0.5, 0);
      const b = this.add.image(0, len - 2, 'radio.bauble').setOrigin(0.5, 0).setTint(cols[i]);
      const glint = this.add.image(-5, len + 26, 'dot').setScale(0.35).setAlpha(0.8);
      c.add([str, b, glint]);
      c.angle = i ? 2 : -2;
      this.tweens.add({ targets: c, angle: i ? -2 : 2, duration: 2400 + i * 500, yoyo: true, repeat: -1, ease: EASE.soft });
    });
  }

  // ================================================================== радиола
  private P(x: number, y: number): [number, number] {
    return [this.Lo.rx + x * this.Lo.s, this.Lo.ry + y * this.Lo.s];
  }

  private buildRadiola(): void {
    const { s } = this.Lo;
    const R = RADIOLA.record;
    const tint = this.ph === 'night' ? 0xe6dcea : this.ph === 'dusk' ? 0xf0e6ee : 0xffffff;
    this.add.image(this.Lo.rx, this.Lo.ry, 'radio.cabinet').setOrigin(0).setScale(s).setDepth(1600).setTint(tint);
    // record on a squashed container → a flat disc seen from above that can spin
    const [cx, cy] = this.P(R.x, R.y);
    const deck = this.add.container(cx, cy).setDepth(1601).setScale(s, s * R.k);
    this.record = this.add.image(0, 0, 'radio.record').setScale(R.r / 124);
    deck.add([this.record, this.add.image(0, 0, 'radio.sheen').setScale(R.r / 124)]);
    this.arm = this.add.graphics().setDepth(1602);
    // dial: warm light behind the glass + pointer
    const Dl = RADIOLA.dial;
    const [dx, dy] = this.P(Dl.x, Dl.y);
    this.dialLit = this.add.graphics().setDepth(1603).setBlendMode(Phaser.BlendModes.ADD);
    this.dialLit.fillStyle(FOCAL.warmWindow, 0.5).fillRoundedRect(dx + 3 * s, dy + 3 * s, (Dl.w - 6) * s, (Dl.h - 6) * s, 10 * s);
    this.dialGlow = this.add.image(dx + (Dl.w * s) / 2, dy + (Dl.h * s) / 2, 'glow').setTint(FOCAL.warmWindow)
      .setBlendMode(Phaser.BlendModes.ADD).setScale(3.4 * s, 1.5 * s).setDepth(1603);
    this.pointer = this.add.image(dx, dy + 8 * s, 'px').setOrigin(0.5, 0).setTint(FOCAL.ornamentRed).setDisplaySize(4 * s, (Dl.h - 16) * s).setDepth(1604);
    this.needle = this.add.graphics().setDepth(1604);
    const lit = radio.playing;
    this.dialLit.setAlpha(lit ? 1 : 0.25);
    this.dialGlow.setAlpha(lit ? 0.75 : 0.18);
    this.drawArmNow();
    this.drawNeedle();
  }

  private drawArmNow(): void {
    const R = RADIOLA.record, A = RADIOLA.arm;
    const a = Phaser.Math.DegToRad(this.armDeg);
    const px = A.x - R.x, py = (A.y - R.y) / R.k;
    const tx = px + Math.cos(a) * A.len, ty = py + Math.sin(a) * A.len;
    const [sx, sy] = this.P(A.x, A.y);
    const [ex, ey] = this.P(R.x + tx, R.y + ty * R.k);
    drawArm(this.arm, sx, sy, ex, ey);
  }

  private drawNeedle(): void {
    const V = RADIOLA.vu;
    const [px, py] = this.P(V.x + V.w / 2, V.pivotY);
    const a = Phaser.Math.DegToRad(-138 + this.vu * 96);
    const len = 42 * this.Lo.s;
    this.needle.clear();
    this.needle.lineStyle(2.5, 0x3a2a2a, 1).lineBetween(px, py, px + Math.cos(a) * len, py + Math.sin(a) * len);
    this.needle.fillStyle(0x3a2a2a, 1).fillCircle(px, py, 4 * this.Lo.s);
  }

  private floatNote(): void {
    const R = RADIOLA.record;
    const fromGrille = Math.random() < 0.5;
    const [x, y] = fromGrille
      ? this.P(RADIOLA.grille.x + 40 + Math.random() * 150, RADIOLA.grille.y + 10)
      : this.P(R.x - 60 + Math.random() * 120, R.y - 20);
    const cols = [FOCAL.gold, FOCAL.cream, 0xf6a6a0, 0xa8d8ef];
    const n = this.add.image(x, y, 'radio.note').setScale(0.5 + Math.random() * 0.35).setTint(cols[Math.floor(Math.random() * cols.length)])
      .setDepth(1650).setAlpha(0).setAngle(-12 + Math.random() * 24);
    const rise = 90 + Math.random() * 70;
    this.tweens.add({ targets: n, alpha: { from: 0, to: 0.95 }, duration: 400 });
    this.tweens.add({ targets: n, y: y - rise, duration: 2400, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: n, x: x + (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 18), duration: 1200, yoyo: true, ease: EASE.soft });
    this.tweens.add({ targets: n, alpha: 0, delay: 1500, duration: 900, onComplete: () => n.destroy() });
  }

  // ================================================================== controls
  private iconBtn(x: number, y: number, r: number, fill: number, alpha: number, onTap: () => void): IconBtn {
    const c = this.add.container(x, y).setDepth(1700);
    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.18).fillCircle(0, 4, r);
    bg.fillStyle(fill, alpha).fillCircle(0, 0, r);
    const icon = this.add.graphics();
    c.add([bg, icon]);
    c.setSize(Math.max(88, r * 2), Math.max(88, r * 2)).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => { this.tweens.killTweensOf(c); c.setScale(0.92); });
    c.on('pointerout', () => c.setScale(1));
    c.on('pointerup', () => {
      this.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' });
      audio.play('tap');
      onTap();
    });
    this.controls.push(c);
    return { c, bg, icon, r };
  }

  private buildControls(): void {
    const Lo = this.Lo;
    const ink = FOCAL.ink;
    const prev = this.iconBtn(W / 2 - 150, Lo.ctrlY, 46, ink, 0.6, () => { if (radio.tracks.length) radio.prev(); });
    const next = this.iconBtn(W / 2 + 150, Lo.ctrlY, 46, ink, 0.6, () => { if (radio.tracks.length) radio.next(); });
    this.playBtn = this.iconBtn(W / 2, Lo.ctrlY, 60, FOCAL.ornamentRed, 0.95, () => {
      if (!radio.tracks.length) { this.pickHint(); return; }
      radio.toggle();
    });
    const skip = (g: G, dir: 1 | -1) => {
      g.fillStyle(FOCAL.snow, 1);
      g.fillTriangle(dir * 14, 0, -dir * 6, -15, -dir * 6, 15);
      g.fillTriangle(dir * -2, 0, -dir * 20, -15, -dir * 20, 15);
      g.fillRoundedRect(dir > 0 ? 14 : -18, -15, 4, 30, 2);
    };
    skip(prev.icon, -1);
    skip(next.icon, 1);

    // second row: shuffle + volume (or the iPhone hint)
    this.shuffleBtn = pill(this, LIST_X0 + 124, Lo.volY, '', () => {
      radio.setShuffle(!radio.shuffle);
      this.toast(tt(radio.shuffle ? 'shuffleOn' : 'shuffleOff'));
    }, { width: 250, height: 68, fontSize: 24 });
    this.shuffleBtn.setDepth(1700);
    const shuffleIcon = this.add.graphics().setDepth(1701);
    this.shuffleBtn.add(shuffleIcon);
    shuffleIcon.setPosition(-86, 0);
    this.shuffleBtn.setData('icon', shuffleIcon);
    this.controls.push(this.shuffleBtn);

    const vx0 = 330, vx1 = W - 60;
    if (radio.volumeSupported) this.volumeSlider(vx0, vx1, Lo.volY);
    else {
      this.add.text((vx0 + vx1) / 2 - 10, Lo.volY, tt('volumeHint'), {
        fontFamily: FONT_UI, fontSize: '22px', color: hex(FOCAL.cream), align: 'center', wordWrap: { width: vx1 - vx0 + 20 },
        shadow: { offsetX: 0, offsetY: 1, color: 'rgba(0,0,0,0.4)', blur: 3, fill: true },
      }).setOrigin(0.5).setDepth(1700).setAlpha(0.9);
    }
  }

  private volumeSlider(x0: number, x1: number, y: number): void {
    const c = this.add.container(0, 0).setDepth(1700);
    const g = this.add.graphics();
    // speaker icon
    g.fillStyle(FOCAL.snow, 0.9);
    g.fillRect(x0 - 2, y - 7, 9, 14);
    g.fillTriangle(x0 + 5, y - 7, x0 + 18, y - 16, x0 + 18, y + 16);
    g.fillTriangle(x0 + 5, y + 7, x0 + 18, y - 16, x0 + 18, y + 16);
    const tx0 = x0 + 44;
    g.fillStyle(FOCAL.ink, 0.55).fillRoundedRect(tx0 - 14, y - 22, x1 - tx0 + 28, 44, 22);
    const fill = this.add.graphics();
    const knob = this.add.circle(0, y, 19, FOCAL.cream).setStrokeStyle(4, FOCAL.gold);
    c.add([g, fill, knob]);
    const set = (v: number) => {
      const x = tx0 + (x1 - tx0) * v;
      knob.x = x;
      fill.clear();
      fill.fillStyle(FOCAL.gold, 0.9).fillRoundedRect(tx0 - 4, y - 5, Math.max(10, x - tx0 + 4), 10, 5);
    };
    set(radio.volume);
    const zone = this.add.zone((tx0 + x1) / 2, y, x1 - tx0 + 60, 88).setDepth(1701).setInteractive();
    const apply = (p: Phaser.Input.Pointer) => { const v = Phaser.Math.Clamp((p.x - tx0) / (x1 - tx0), 0, 1); radio.setVolume(v); set(v); };
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => { apply(p); knob.setScale(1.15); });
    zone.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) apply(p); });
    zone.on('pointerup', () => knob.setScale(1));
    zone.on('pointerout', () => knob.setScale(1));
  }

  private drawPlayIcon(): void {
    const g = this.playBtn.icon;
    g.clear();
    g.fillStyle(FOCAL.cream, 1);
    if (radio.playing || radio.preparing) {
      g.fillRoundedRect(-17, -20, 12, 40, 4);
      g.fillRoundedRect(5, -20, 12, 40, 4);
    } else {
      g.fillTriangle(-12, -22, -12, 22, 24, 0);
    }
  }

  private drawShuffle(): void {
    const on = radio.shuffle;
    const g = this.shuffleBtn.getData('icon') as G;
    const col = on ? FOCAL.gold : FOCAL.snow;
    g.clear();
    g.lineStyle(4, col, on ? 1 : 0.7);
    g.beginPath(); g.moveTo(-20, -10); g.lineTo(-8, -10); g.lineTo(6, 10); g.lineTo(14, 10); g.strokePath();
    g.beginPath(); g.moveTo(-20, 10); g.lineTo(-8, 10); g.lineTo(6, -10); g.lineTo(14, -10); g.strokePath();
    g.fillStyle(col, on ? 1 : 0.7);
    g.fillTriangle(22, -10, 13, -17, 13, -3);
    g.fillTriangle(22, 10, 13, 3, 13, 17);
    this.shuffleBtn.setLabel(`      ${tt(on ? 'shuffleOn' : 'shuffleOff')}`);
  }

  // ================================================================== state → view
  private onRadio(ev: RadioEvent): void {
    if (ev === 'message') { this.showMessage(); return; }
    this.refresh(ev === 'tracks');
  }

  private showMessage(): void {
    if (radio.message.n === this.lastMsg) return;
    this.lastMsg = radio.message.n;
    this.toast(radio.message.text, 4200);
  }

  private refresh(rebuild = false): void {
    const cur = radio.current;
    const has = radio.tracks.length > 0;
    const editable = has || radio.builtins.length > 0;
    if (cur) {
      this.fit(this.nowText, cur.title, 640);
      this.fit(this.artistText, cur.artist ?? '', 600);
      if (radio.preparing) this.artistText.setText(tt('preparing'));
      else if (!radio.playing) this.artistText.setText(cur.artist ? `${this.artistText.text}  ·  ${tt('paused')}` : tt('paused'));
    } else {
      this.nowText.setText(radio.loaded ? '' : '…');
      this.artistText.setText('');
    }
    this.drawPlayIcon();
    this.drawShuffle();
    for (const c of this.controls) c.setAlpha(has ? 1 : 0.45);
    this.playBtn.c.setAlpha(1);
    this.tuneText.setVisible(radio.preparing);
    this.editPill.setVisible(editable);
    if (!editable && this.editMode) this.editMode = false;
    this.editPill.setLabel(tt(this.editMode ? 'done' : 'edit'));
    if (!this.importing) {
      this.addPill.setPosition(editable ? W / 2 - 80 : W / 2, this.Lo.bottomY);
    }
    const lit = radio.playing;
    this.tweens.add({ targets: this.dialLit, alpha: lit ? 1 : 0.25, duration: 500 });
    this.tweens.add({ targets: this.dialGlow, alpha: lit ? 0.75 : 0.18, duration: 500 });
    this.renderList(rebuild);
    this.showMessage();
  }

  private fit(txt: Phaser.GameObjects.Text, s: string, maxW: number): void {
    txt.setText(s);
    if (txt.width <= maxW) return;
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      txt.setText(s.slice(0, mid).trimEnd() + '…');
      if (txt.width <= maxW) lo = mid; else hi = mid - 1;
    }
    txt.setText(s.slice(0, lo).trimEnd() + '…');
  }

  // ================================================================== playlist
  private renderList(rebuild: boolean): void {
    void rebuild;
    this.list.removeAll(true);
    this.rows = [];
    this.emptyBox?.destroy();
    this.emptyBox = undefined;
    const Lo = this.Lo;
    const viewH = Lo.listBottom - Lo.listTop;
    const shownBuiltins = radio.builtins.filter((b) => this.editMode || !radio.isHidden(b));
    if (!shownBuiltins.length && !radio.mine.length) {
      this.maxScroll = 0;
      this.scrollY = 0;
      this.applyScroll();
      if (!radio.loaded) return;
      const cy = (Lo.listTop + Lo.listBottom) / 2;
      const box = this.add.container(W / 2, cy).setDepth(1001);
      const txt = this.add.text(0, 14, emptyText(false), {
        fontFamily: FONT_UI, fontSize: viewH < 300 ? '24px' : '27px', color: hex(FOCAL.snow), align: 'center', wordWrap: { width: 560 }, lineSpacing: 6,
      }).setOrigin(0.5);
      const note = this.add.image(0, -txt.height / 2 - 26, 'radio.note').setTint(FOCAL.gold).setScale(0.9);
      this.tweens.add({ targets: note, y: note.y - 8, angle: 8, duration: 1300, yoyo: true, repeat: -1, ease: EASE.soft });
      box.add([txt, note]);
      this.emptyBox = box;
      return;
    }
    let y = 0;
    const curId = radio.current?.id;
    if (shownBuiltins.length) {
      y = this.heading(y, tt('builtinSection'));
      shownBuiltins.forEach((tr, i) => { y = this.songRow(y, tr, i, curId); });
    }
    y = this.heading(y, tt('mineSection'));
    if (radio.mine.length) radio.mine.forEach((tr, i) => { y = this.songRow(y, tr, i, curId); });
    else if (radio.loaded) {
      const c = this.add.container(0, y);
      const t = this.add.text(W / 2, HINT_H / 2, emptyText(true), {
        fontFamily: FONT_UI, fontSize: '23px', color: hex(FOCAL.cream), align: 'center', wordWrap: { width: LIST_X1 - LIST_X0 - 60 }, lineSpacing: 4,
      }).setOrigin(0.5).setAlpha(0.8);
      c.add(t);
      this.list.add(c);
      this.rows.push({ c, y, h: HINT_H });
      y += HINT_H;
    }
    this.maxScroll = Math.max(0, y - viewH + 8);
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    this.applyScroll();
  }

  private heading(y: number, label: string): number {
    const c = this.add.container(0, y);
    const t = this.add.text(LIST_X0 + 18, HEAD_H / 2 + 6, label.toUpperCase(), {
      fontFamily: FONT_UI, fontSize: '21px', fontStyle: 'bold', color: hex(FOCAL.gold),
    }).setOrigin(0, 0.5).setAlpha(0.9);
    const line = this.add.graphics();
    line.fillStyle(FOCAL.gold, 0.28).fillRect(t.x + t.width + 16, HEAD_H / 2 + 6, Math.max(0, LIST_X1 - 18 - (t.x + t.width + 16)), 2);
    c.add([t, line]);
    this.list.add(c);
    this.rows.push({ c, y, h: HEAD_H });
    return y + HEAD_H;
  }

  private songRow(y: number, tr: RadioTrack, i: number, curId: string | undefined): number {
    const c = this.add.container(0, y + ROW_H / 2);
    const isCur = tr.id === curId;
    const bt = isBuiltin(tr) ? tr : null;
    const hidden = !!bt && radio.isHidden(bt);
    const bg = this.add.graphics();
    if (isCur) bg.fillStyle(FOCAL.gold, 0.22).fillRoundedRect(LIST_X0, -ROW_H / 2 + 6, LIST_X1 - LIST_X0, ROW_H - 12, 22);
    else if (i % 2) bg.fillStyle(0xffffff, 0.04).fillRoundedRect(LIST_X0, -ROW_H / 2 + 6, LIST_X1 - LIST_X0, ROW_H - 12, 22);
    c.add(bg);
    if (isCur) {
      const n = this.add.image(LIST_X0 + 36, 0, 'radio.note').setTint(FOCAL.gold).setScale(0.62);
      if (radio.playing || radio.preparing) this.tweens.add({ targets: n, y: -5, angle: 10, duration: radio.preparing ? 900 : 420, yoyo: true, repeat: -1, ease: EASE.soft });
      c.add(n);
    } else if (bt) {
      // a little star for the built-in melodies
      c.add(this.add.text(LIST_X0 + 36, 0, '✦', { fontFamily: FONT_UI, fontSize: '22px', color: hex(FOCAL.gold) }).setOrigin(0.5).setAlpha(0.55));
    } else {
      c.add(this.add.text(LIST_X0 + 36, 0, String(i + 1), { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5).setAlpha(0.45));
    }
    const maxW = (this.editMode ? (bt ? 450 : 470) : LIST_X1 - 24) - (LIST_X0 + 72);
    const artist = hidden ? `${tr.artist ?? ''}  ·  ${tt('hiddenTag')}` : tr.artist;
    const titleT = this.add.text(LIST_X0 + 72, artist ? -14 : 0, '', {
      fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: hex(isCur ? FOCAL.gold : FOCAL.snow),
    }).setOrigin(0, 0.5);
    this.fit(titleT, tr.title, maxW);
    c.add(titleT);
    if (artist) {
      const a = this.add.text(LIST_X0 + 72, 18, '', { fontFamily: FONT_UI, fontSize: '21px', color: hex(FOCAL.cream) }).setOrigin(0, 0.5).setAlpha(0.7);
      this.fit(a, artist, maxW);
      c.add(a);
    }
    if (hidden) { titleT.setAlpha(0.45); }
    if (this.editMode && bt) {
      // Скрыть / Показать
      const w = 150, x = LIST_X1 - 14 - w / 2;
      const g = this.add.graphics();
      g.fillStyle(hidden ? FOCAL.gold : FOCAL.ink, hidden ? 0.85 : 0.7).fillRoundedRect(x - w / 2, -26, w, 52, 26);
      const tx = this.add.text(x, 0, tt(hidden ? 'show' : 'hide'), { fontFamily: FONT_UI, fontSize: '23px', fontStyle: 'bold', color: hex(hidden ? FOCAL.ink : FOCAL.snow) }).setOrigin(0.5);
      c.add([g, tx]);
    } else if (this.editMode) {
      const btn = (x: number, glyph: string, fill: number, alpha: number, enabled: boolean) => {
        const g = this.add.graphics();
        g.fillStyle(fill, alpha).fillCircle(x, 0, 28);
        const tx = this.add.text(x, 0, glyph, { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
        if (!enabled) { g.setAlpha(0.3); tx.setAlpha(0.3); }
        c.add([g, tx]);
      };
      btn(514, '↑', FOCAL.ink, 0.7, i > 0);
      btn(590, '↓', FOCAL.ink, 0.7, i < radio.mine.length - 1);
      btn(LIST_X1 - 32, '✕', FOCAL.ornamentRed, 0.8, true);
    }
    this.list.add(c);
    this.rows.push({ track: tr, c, y, h: ROW_H, mineIdx: bt ? undefined : i });
    return y + ROW_H;
  }

  private ensureCurrentVisible(): void {
    const row = this.rows.find((r) => r.track && r.track.id === radio.current?.id);
    if (!row) return;
    const viewH = this.Lo.listBottom - this.Lo.listTop;
    const top = row.y, bottom = top + row.h;
    if (top < this.scrollY) this.scrollY = Math.max(0, top - HEAD_H);
    else if (bottom > this.scrollY + viewH) this.scrollY = Math.min(this.maxScroll, bottom - viewH + 8);
    this.applyScroll();
  }

  private applyScroll(): void {
    this.list.y = Math.round(this.Lo.listTop - this.scrollY);
    // rows far outside the window are hidden (cheaper; the covers hide partial ones)
    const top = this.scrollY - ROW_H, bottom = this.scrollY + (this.Lo.listBottom - this.Lo.listTop) + ROW_H;
    for (const r of this.rows) r.c.setVisible(r.y + r.h > top && r.y < bottom);
  }

  private inList(p: Phaser.Input.Pointer): boolean {
    return p.y >= this.Lo.listTop && p.y <= this.Lo.listBottom && p.x >= LIST_X0 - 12 && p.x <= LIST_X1 + 12;
  }

  /** The song row under screen y (headings and the hint don't count). */
  private rowAt(y: number): Row | undefined {
    const ly = y - this.Lo.listTop + this.scrollY;
    const r = this.rows.find((x) => ly >= x.y && ly < x.y + x.h);
    return r?.track ? r : undefined;
  }

  private wireScrolling(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.inList(p) || this.leaving()) return;
      this.vel = 0;
      const row = this.rowAt(p.y);
      const own = row?.track && !isBuiltin(row.track) ? row.track : undefined;
      const long = own && !this.editMode ? this.time.delayedCall(650, () => {
        if (!this.drag || this.drag.moved) return;
        this.drag.fired = true;
        audio.play('pop', { volume: 0.5 });
        this.askRemove(own);
      }) : undefined;
      this.drag = { startY: p.y, startScroll: this.scrollY, moved: false, lastY: p.y, lastT: this.time.now, long };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || !p.isDown) return;
      const dy = p.y - d.startY;
      if (!d.moved && Math.abs(dy) > 12) { d.moved = true; d.long?.remove(); }
      if (!d.moved) return;
      let s = d.startScroll - dy;
      if (s < 0) s *= 0.4;
      else if (s > this.maxScroll) s = this.maxScroll + (s - this.maxScroll) * 0.4;
      const now = this.time.now;
      this.vel = Phaser.Math.Linear(this.vel, -(p.y - d.lastY) / Math.max(1, now - d.lastT), 0.6);
      d.lastY = p.y;
      d.lastT = now;
      this.scrollY = s;
      this.applyScroll();
    });
    const end = (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d) return;
      this.drag = undefined;
      d.long?.remove();
      if (d.moved) { if (this.time.now - d.lastT > 90) this.vel = 0; return; }
      this.vel = 0;
      if (d.fired || !this.inList(p)) return;
      const row = this.rowAt(p.y);
      if (row) this.onRowTap(row, p.x);
    };
    this.input.on('pointerup', end);
    this.input.on('pointerupoutside', end);
  }

  private onRowTap(row: Row, x: number): void {
    const tr = row.track;
    if (!tr) return;
    const id = tr.id;
    if (this.editMode && isBuiltin(tr)) {
      if (x >= LIST_X1 - 180) { audio.play('tap'); this.toggleHidden(tr); return; }
      if (radio.isHidden(tr)) return; // a hidden melody doesn't play: show it first
    } else if (this.editMode) {
      if (x > 480 && x < 552) { audio.play('tap'); void radio.move(id, -1); return; }
      if (x >= 552 && x < 628) { audio.play('tap'); void radio.move(id, 1); return; }
      if (x >= 628) { audio.play('tap'); this.askRemove(tr); return; }
    }
    audio.play('tap');
    this.tweens.add({ targets: row.c, scale: { from: 0.98, to: 1 }, duration: 200 });
    // gesture-safe: plays synchronously inside this tap
    if (radio.current?.id === id && (radio.playing || radio.preparing)) return;
    radio.playId(id);
  }

  private toggleHidden(tr: BuiltinTrack): void {
    radio.setHidden(tr, !radio.isHidden(tr));
  }

  private askRemove(tr: RadioTrack): void {
    // let the tap sound / pop finish before the system dialog freezes the page
    this.time.delayedCall(60, () => {
      if (!window.confirm(tt('removeAsk', { title: tr.title }))) return;
      audio.play('whoosh', { volume: 0.5 });
      void radio.remove(tr.id);
    });
  }

  private toggleEdit(): void {
    this.editMode = !this.editMode;
    this.refresh(true);
  }

  update(_t: number, dtRaw: number): void {
    const dt = Math.min(dtRaw, 50);
    // ---- scroll momentum
    if (!this.drag?.moved) {
      let changed = false;
      if (Math.abs(this.vel) > 0.01) { this.scrollY += this.vel * dt; this.vel *= Math.pow(0.95, dt / 16.7); changed = true; } else this.vel = 0;
      const target = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
      if (Math.abs(target - this.scrollY) > 0.5) { this.scrollY += (target - this.scrollY) * Math.min(1, 0.2 * (dt / 16.7)); changed = true; }
      else if (this.scrollY !== target) { this.scrollY = target; changed = true; }
      if (changed) this.applyScroll();
    }
    // ---- record, arm, dial, VU
    const playing = radio.playing;
    this.spin = Phaser.Math.Linear(this.spin, playing ? 0.2 : radio.preparing ? 0.05 : 0, Math.min(1, dt / 400));
    if (this.spin > 0.001) this.record.angle += this.spin * dt;
    const armTarget = playing || (radio.on && radio.tracks.length) ? armAngleFor(116 - 52 * radio.progress) : ARM_REST;
    if (Math.abs(armTarget - this.armDeg) > 0.05) {
      this.armDeg += (armTarget - this.armDeg) * Math.min(1, dt / 260);
      this.drawArmNow();
    }
    this.pointer.x = this.P(RADIOLA.dial.x + 16 + (RADIOLA.dial.w - 32) * radio.progress, 0)[0];
    const now = this.time.now;
    if (now > this.vuNext) {
      this.vuTarget = playing ? 0.35 + Math.random() * 0.5 : 0;
      this.vuNext = now + 90 + Math.random() * 140;
    }
    const nv = Phaser.Math.Linear(this.vu, this.vuTarget, Math.min(1, dt / 90));
    if (Math.abs(nv - this.vu) > 0.002) { this.vu = nv; this.drawNeedle(); }
    if (playing && now > this.noteAt) { this.noteAt = now + 650 + Math.random() * 500; this.floatNote(); }
  }

  // ================================================================== adding songs
  private fileInput(): HTMLInputElement {
    let el = document.getElementById(FILE_INPUT_ID) as HTMLInputElement | null;
    if (!el) {
      el = document.createElement('input');
      el.type = 'file';
      el.id = FILE_INPUT_ID;
      // Android pickers filter by this list: include the formats Chrome plays there (ogg / opus / flac)
      el.accept = 'audio/*,.m4a,.mp3,.aac,.wav,.ogg,.oga,.opus,.flac';
      el.multiple = true;
      el.tabIndex = -1;
      el.setAttribute('aria-hidden', 'true');
      // not display:none — iOS won't open the picker for it
      Object.assign(el.style, { position: 'fixed', left: '-200px', top: '0', width: '1px', height: '1px', opacity: '0' });
      document.body.appendChild(el);
    }
    return el;
  }

  private wireFileInput(): void {
    const el = this.fileInput();
    el.onchange = () => {
      const files = el.files ? [...el.files] : [];
      el.value = '';
      if (files.length) void this.importFiles(files);
    };
  }

  private pickFiles(): void {
    if (this.importing || this.leaving()) return;
    // must stay synchronous inside the tap: iOS only opens the picker from a user gesture
    this.fileInput().click();
  }

  private pickHint(): void {
    this.tweens.add({ targets: this.addPill, scale: { from: 1.12, to: 1 }, duration: 420, ease: 'Back.easeOut' });
  }

  private async importFiles(files: File[]): Promise<void> {
    this.importing = true;
    this.addPill.disableInteractive().setAlpha(0.8);
    const res = await radio.add(files, (n, total) => {
      if (this.sys.isActive()) this.addPill.setLabel(tt('importing', { n: Math.min(total, n + 1), total }));
    });
    if (!this.sys.isActive()) return;
    this.importing = false;
    this.addPill.setLabel(tt('add'));
    this.addPill.setInteractive({ useHandCursor: true }).setAlpha(1);
    const parts: string[] = [];
    if (res.added.length) parts.push(tt('added', { n: res.added.length }));
    if (res.duplicates) parts.push(tt('dupes', { n: res.duplicates }));
    if (res.notAudio) parts.push(tt('notAudio', { n: res.notAudio }));
    if (res.failed) parts.push(tt('failed', { n: res.failed }));
    if (res.added.length) {
      audio.play('success', { volume: 0.6 });
      parts.push(songCount(radio.mine.length));
    }
    if (!res.quota) this.toast(res.added.length ? parts.join(' · ') : [tt('nothingAdded'), ...parts].join(' · '), 4200);
    this.refresh(true);
    if (res.added.length) {
      // show the first new song
      const row = this.rows.find((r) => r.track?.id === res.added[0].id);
      const viewH = this.Lo.listBottom - this.Lo.listTop;
      if (row && row.y + row.h > this.scrollY + viewH) this.scrollY = Math.min(this.maxScroll, row.y + row.h - viewH + 8);
      this.applyScroll();
    }
  }

  // ================================================================== misc
  private toast(text: string, ms = 2600): void {
    this.toastC?.destroy();
    const txt = this.add.text(0, 0, text, {
      fontFamily: FONT_UI, fontSize: '23px', fontStyle: 'bold', color: hex(FOCAL.snow), align: 'center', wordWrap: { width: 600 },
    }).setOrigin(0.5);
    const w = Math.min(660, txt.width + 44), h = txt.height + 24;
    const bg = this.add.graphics();
    bg.fillStyle(FOCAL.ink, 0.88).fillRoundedRect(-w / 2, -h / 2, w, h, Math.min(h / 2, 28));
    const c = this.add.container(W / 2, this.Lo.listBottom - h / 2 - 12, [bg, txt]).setDepth(2100).setAlpha(0);
    this.toastC = c;
    this.tweens.add({ targets: c, alpha: 1, y: c.y - 8, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 0, delay: ms, duration: 400, onComplete: () => { c.destroy(); if (this.toastC === c) this.toastC = undefined; } });
  }

  private leaving(): boolean {
    return !!(this as unknown as { __leaving?: boolean }).__leaving;
  }

  private leave(): void {
    fadeTo(this, 'hub');
  }
}
