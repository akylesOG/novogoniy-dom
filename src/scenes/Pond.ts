import Phaser from 'phaser';
import { audio } from '../core/audio';
import { phase as clockPhase } from '../core/clock';
import { debug, markSceneReady } from '../core/debug';
import { t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { addLampGlow, addSnowStreaks, applyCinematicLook } from '../core/look';
import { choreKey, placeChores, type ChoreDef } from '../core/registry';
import { store } from '../core/save';
import { FOCAL, FONT_UI, H, PALETTES, hex } from '../core/style';
import { fadeIn, fadeTo, pill } from '../core/ui';
import { addBackdrop, addSnow } from '../world';
import { EXTERIOR_TINT } from './hub/paint';
import { bakeGround, bakeProp, bakeScenery, groundKey } from './pond/art';
import { pondLayout, type Pt } from './pond/layout';

/**
 * POND — the village pond as its own lobby (like the home hub). Reached from the village map ('Пруд'); one tappable
 * spot per pond chore (placeChores('pond')): a small prop, a name pill and the usual done ★ badge. Only chores that
 * exist are shown. Chores with room 'pond' come back here (ChoreScene.exitToHub); ← / system back → the map.
 * Test hook: window.__pond = { ready, spots: [ids], pos: { id: {x, y} } }.
 */
export default class Pond extends Phaser.Scene {
  private leaving = false;

  constructor() { super('pond'); }

  create(): void {
    this.leaving = false;
    const ph = clockPhase(), L = pondLayout(H);
    fadeIn(this);
    addBackdrop(this, { kind: 'outdoor', snow: false, horizon: Phaser.Math.Clamp(1 - (L.top - 150) / H, 0.55, 0.95), moon: { x: 0.74, y: 0.1 } });
    bakeGround(this, L);
    this.add.image(0, L.top, groundKey(H)).setOrigin(0).setDepth(10).setTint(EXTERIOR_TINT[ph]);
    const sc = bakeScenery(this, L);
    this.add.image(0, 0, `pond.scenery.${H}`).setOrigin(0).setDepth(30).setTint(EXTERIOR_TINT[ph]);
    this.addLights(sc, ph);
    this.skaters(L);

    const defs = placeChores('pond').filter((c) => !c.debugOnly || debug.debug);
    const pos = this.spots(L, defs);

    addSnow(this, { density: 0.5, depth: 900 });
    const rows = uiRows(this.game);
    pill(this, rows.left + 46, rows.top + 38, '', () => this.exitToHub(), { icon: '←', width: 92 });
    const starPill = pill(this, rows.right - 80, rows.top + 38, String(store.get().stars), undefined, { icon: '★', width: 160 });
    this.events.once('shutdown', store.onChange((s) => starPill.setLabel(String(s.stars))));

    audio.playMusic('hub');
    applyCinematicLook(this, { phase: ph });
    addSnowStreaks(this, { density: 0.8 });
    (window as unknown as { __pond?: unknown }).__pond = { ready: true, spots: defs.map((d) => d.id), pos, H };
    markSceneReady('pond');
  }

  /** Back to the village map, standing at the pond. Also used by the system back button (core/back.ts). */
  exitToHub(): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, 'map', { at: 'pond' });
  }

  private addLights(sc: { lamps: Pt[]; bulbs: Pt[] }, ph: ReturnType<typeof clockPhase>): void {
    const g = PALETTES[ph].windowGlow;
    for (const p of sc.lamps) addLampGlow(this, p.x, p.y, 0xffa646, 150, { depth: 40, alpha: 0.5 + 0.5 * g });
    const colors = [0xffc46b, 0xff7a6b, 0x7fd6ff, 0xb6f08a];
    const groups: Phaser.GameObjects.Image[][] = [[], [], []];
    sc.bulbs.forEach((b, i) => {
      const im = this.add.image(b.x, b.y, 'glow').setTint(colors[i % 4]).setBlendMode(Phaser.BlendModes.ADD).setScale(0.42).setAlpha(0.5 + 0.5 * g).setDepth(41);
      groups[i % 3].push(im);
    });
    groups.forEach((ims, i) => this.tweens.add({ targets: ims, alpha: 0.35, duration: 900, delay: i * 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
  }

  /** Tiny kids skating far away (behind the spots). */
  private skaters(L: ReturnType<typeof pondLayout>): void {
    const cols = [0xd8434e, 0x3f6fb0, 0xf2c14e];
    cols.forEach((col, i) => {
      const y = L.ice.y - L.ice.ry * (0.62 - i * 0.07), sc = 0.42 - i * 0.03;
      const g = this.add.graphics();
      g.fillStyle(0x233049, 0.9).fillEllipse(0, 2, 22, 7);
      g.fillStyle(col, 1).fillRoundedRect(-7, -30, 14, 26, 6);
      g.fillStyle(0xf1d2b5, 1).fillCircle(0, -36, 7);
      g.fillStyle(col, 1).fillCircle(0, -41, 6);
      const k = this.add.container(120 + i * 60, y, [g]).setScale(sc).setDepth(50);
      const x0 = 150 + i * 40, x1 = 570 - i * 30;
      k.x = x0;
      this.tweens.add({
        targets: k, x: x1, duration: 6500 + i * 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 900,
        onYoyo: () => k.setScale(-sc, sc), onRepeat: () => k.setScale(sc, sc),
      });
      this.tweens.add({ targets: g, angle: { from: -4, to: 4 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
  }

  private spots(L: ReturnType<typeof pondLayout>, defs: ChoreDef[]): Record<string, Pt> {
    const unknown = defs.filter((d) => !L.spots[d.id]);
    const pos: Record<string, Pt> = {};
    let busy = false;
    defs.forEach((def, i) => {
      const p = L.spots[def.id] ?? L.fallback(unknown.indexOf(def), unknown.length);
      pos[def.id] = { x: p.x, y: p.y - 60 };
      const depth = 100 + p.y / 10;
      const done = store.isDoneToday(def.id);
      this.add.image(p.x, p.y + 4, bakeProp(this, def.id)).setOrigin(0.5, 1).setDepth(depth);
      // warm focal glow under the prop
      this.add.image(p.x, p.y - 40, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6).setAlpha(done ? 0.18 : 0.3).setDepth(depth - 1);

      const m = this.add.container(p.x, p.y - 60).setDepth(900);
      if (!done) {
        const disc = this.add.image(0, 0, 'dot').setTint(FOCAL.ink).setAlpha(0.32).setScale(1.9);
        const glow = this.add.image(0, 0, 'glow').setTint(FOCAL.gold).setBlendMode(Phaser.BlendModes.ADD).setScale(0.7).setAlpha(0.7);
        const ring = this.add.circle(0, 0, 22).setStrokeStyle(3, FOCAL.gold, 0.95);
        const spark = this.add.image(0, 0, 'spark').setTint(FOCAL.gold).setScale(1.1);
        const dot = this.add.image(0, 0, 'dot').setTint(0xffffff).setScale(0.42);
        m.add([disc, glow, ring, spark, dot]);
        const delay = (i * 370) % 1400;
        this.tweens.add({ targets: glow, scale: 1.0, alpha: 1, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay });
        this.tweens.add({ targets: spark, scale: 1.45, angle: 45, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay });
        this.tweens.add({ targets: ring, scale: { from: 0.7, to: 1.7 }, alpha: { from: 0.9, to: 0 }, duration: 1800, repeat: -1, ease: 'Sine.easeOut', delay, repeatDelay: 600 });
      } else {
        m.add([
          this.add.image(1, 3, 'star').setTint(FOCAL.ink).setAlpha(0.35).setScale(0.62),
          this.add.image(0, 0, 'star').setTint(FOCAL.gold).setScale(0.6),
          this.add.text(0, 2, '✓', { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.ink) }).setOrigin(0.5),
        ]);
        m.setPosition(p.x + 56, p.y - 118);
        this.tweens.add({ targets: m, y: m.y - 4, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 200 });
      }

      // label pill under the prop
      const txt = this.add.text(0, 0, t(`${def.id}.title`), { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: hex(FOCAL.snow) }).setOrigin(0.5);
      const w = txt.width + 36, h = 44;
      const bg = this.add.graphics().fillStyle(FOCAL.ink, 0.62).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      const lx = Phaser.Math.Clamp(p.x, w / 2 + 14, 720 - w / 2 - 14);
      this.add.container(lx, p.y + 34, [bg, txt]).setDepth(901);

      const zone = this.add.zone(p.x, p.y - 50, 150, 170).setDepth(902).setInteractive({ useHandCursor: true });
      zone.setData('choreId', def.id);
      zone.on('pointerup', () => {
        if (busy || this.leaving) return;
        busy = true;
        audio.play('tap');
        audio.play('pop', { volume: 0.5, pitch: 1.2 });
        this.tweens.killTweensOf(m);
        m.setScale(1.35);
        this.tweens.add({ targets: m, scale: 1, duration: 260, ease: 'Back.easeOut' });
        this.time.delayedCall(320, () => { this.leaving = true; fadeTo(this, choreKey(def.id)); });
      });
    });
    return pos;
  }
}
