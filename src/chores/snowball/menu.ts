import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { FOCAL, FONT_ROUND, FONT_UI, H, W, hex } from '../../core/style';
import { label, panel, pill, title } from '../../core/ui';
import { DIFFS, LEVELS, totalFlakes, unlocked, type Diff, type Mode, type Progress } from './modes';

/**
 * SNOWBALL menus: mode picker, level grid, level intro, level result, endless game over.
 * Built once per screen (no per-frame work). Every tappable thing reports its world position in `ui`
 * so the e2e script can tap real buttons.
 */
type C = Phaser.GameObjects.Container;
type TT = (key: string, vars?: Record<string, string | number>) => string;
export type UiMap = Record<string, { x: number; y: number }>;
export const MENU_DEPTH = 2100;

function tappable(scene: Phaser.Scene, c: C, w: number, h: number, onTap: () => void): void {
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => { scene.tweens.killTweensOf(c); c.setScale(0.95); });
  c.on('pointerout', () => c.setScale(1));
  c.on('pointerup', () => {
    scene.tweens.add({ targets: c, scale: 1, duration: 220, ease: 'Back.easeOut' });
    audio.play('tap');
    onTap();
  });
}

/** Big two-line mode card. */
function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number, head: string, sub: string, color: number, icon: string, onTap: () => void): C {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(FOCAL.ink, 0.3); g.fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 30);
  g.fillStyle(color, 0.95); g.fillRoundedRect(-w / 2, -h / 2, w, h, 30);
  g.fillStyle(0xffffff, 0.14); g.fillRoundedRect(-w / 2 + 10, -h / 2 + 6, w - 20, h * 0.36, 22);
  const ic = scene.add.text(-w / 2 + 52, 0, icon, { fontFamily: FONT_UI, fontSize: '46px' }).setOrigin(0.5);
  const t1 = scene.add.text(-w / 2 + 100, -16, head, { fontFamily: FONT_ROUND, fontSize: '38px', color: hex(FOCAL.snow), fontStyle: 'bold' }).setOrigin(0, 0.5);
  const t2 = scene.add.text(-w / 2 + 100, 24, sub, { fontFamily: FONT_UI, fontSize: '23px', color: hex(0xfff4d6) }).setOrigin(0, 0.5);
  c.add([g, ic, t1, t2]);
  tappable(scene, c, w, h, onTap);
  return c;
}

/** Three-way difficulty switch. */
function diffRow(scene: Phaser.Scene, parent: C, ox: number, oy: number, tt: TT, sel: Diff, onSel: (d: Diff) => void, ui: UiMap): void {
  const w = 190, h = 64;
  const items = DIFFS.map((d, i) => {
    const x = (i - 1) * (w + 12);
    const c = scene.add.container(x, 0);
    const g = scene.add.graphics();
    const txt = scene.add.text(0, 1, tt(`d.${d}`), { fontFamily: FONT_UI, fontSize: '27px', color: hex(FOCAL.snow), fontStyle: 'bold' }).setOrigin(0.5);
    c.add([g, txt]);
    ui[`diff.${d}`] = { x: ox + x, y: oy };
    return { d, c, g };
  });
  const paint = (cur: Diff) => items.forEach(({ d, g }) => {
    g.clear();
    const on = d === cur;
    g.fillStyle(on ? (d === 'easy' ? FOCAL.pineLight : d === 'normal' ? FOCAL.tangerine : FOCAL.ornamentRed) : FOCAL.ink, on ? 1 : 0.45);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    if (on) { g.lineStyle(3, 0xffffff, 0.8); g.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2); }
  });
  items.forEach(({ d, c }) => tappable(scene, c, w, h, () => { paint(d); onSel(d); }));
  paint(sel);
  const row = scene.add.container(ox - parent.x, oy - parent.y, items.map((i) => i.c));
  parent.add(row);
}

export function modePicker(scene: Phaser.Scene, tt: TT, p: Progress, diff: Diff, onPick: (m: Mode) => void, onDiff: (d: Diff) => void): { c: C; ui: UiMap } {
  const ui: UiMap = {};
  const cy = H / 2 + 30;
  const c = scene.add.container(W / 2, cy).setDepth(MENU_DEPTH);
  c.add(panel(scene, 0, 0, 660, 800, 0.62));
  c.add(title(scene, 0, -330, tt('title'), 70));
  c.add(label(scene, 0, -268, tt('m.pick'), 28));
  const rows: [Mode, string, string, number, string][] = [
    ['normal', tt('m.normal'), tt('m.normalSub'), FOCAL.pine, '☃'],
    ['levels', tt('m.levels'), tt('m.levelsSub', { n: totalFlakes(p, diff) }), 0x3f6fb0, '❄'],
    ['endless', tt('m.endless'), tt('m.endlessSub', { n: p.best[diff] }), FOCAL.beet, '∞'],
  ];
  const subs: Phaser.GameObjects.Text[] = [];
  rows.forEach(([m, head, sub, col, icon], i) => {
    const y = -170 + i * 130;
    const k = card(scene, 0, y, 580, 112, head, sub, col, icon, () => onPick(m));
    subs.push(k.list[3] as Phaser.GameObjects.Text);
    c.add(k);
    ui[m] = { x: W / 2, y: cy + y };
  });
  c.add(label(scene, 0, 210, tt('m.diff'), 24, 0xdfe8f5));
  diffRow(scene, c, W / 2, cy + 272, tt, diff, (d) => {
    subs[1].setText(tt('m.levelsSub', { n: totalFlakes(p, d) }));
    subs[2].setText(tt('m.endlessSub', { n: p.best[d] }));
    onDiff(d);
  }, ui);
  popIn(scene, c, cy);
  return { c, ui };
}

export function levelGrid(scene: Phaser.Scene, tt: TT, p: Progress, diff: Diff, onLevel: (i: number) => void, onBack: () => void, onDiff: (d: Diff) => void): { c: C; ui: UiMap } {
  const ui: UiMap = {};
  const cy = H / 2 + 30;
  const c = scene.add.container(W / 2, cy).setDepth(MENU_DEPTH);
  c.add(panel(scene, 0, 0, 680, 840, 0.62));
  c.add(title(scene, 0, -355, tt('m.levels'), 66));
  const cw = 116, ch = 132, gap = 12;
  const cells: { g: Phaser.GameObjects.Graphics; flakes: Phaser.GameObjects.Image[]; i: number; open: boolean }[] = [];
  const paintFlakes = (d: Diff) => cells.forEach(({ flakes, i, open }) => flakes.forEach((f, k) => {
    f.setTint(k < p.lv[d][i] ? FOCAL.gold : 0x7a86a0).setAlpha(open ? 1 : 0.35);
  }));
  LEVELS.forEach((_, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    const x = (col - 2) * (cw + gap), y = -170 + row * (ch + gap);
    const open = unlocked(p, i);
    const k = scene.add.container(x, y);
    const g = scene.add.graphics();
    const tier = i < 5 ? 0x3f7a5e : i < 10 ? 0x3f6fb0 : 0x8a3f6e;
    g.fillStyle(FOCAL.ink, 0.3); g.fillRoundedRect(-cw / 2 + 2, -ch / 2 + 5, cw, ch, 22);
    g.fillStyle(open ? tier : 0x4a5266, open ? 0.95 : 0.8); g.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 22);
    g.fillStyle(0xffffff, 0.12); g.fillRoundedRect(-cw / 2 + 8, -ch / 2 + 5, cw - 16, 36, 14);
    k.add(g);
    if (open) k.add(scene.add.text(0, -16, String(i + 1), { fontFamily: FONT_ROUND, fontSize: '46px', color: hex(FOCAL.snow), fontStyle: 'bold' }).setOrigin(0.5));
    else k.add(scene.add.image(0, -16, 'snowball.lock').setScale(0.6));
    const flakes = [0, 1, 2].map((n) => scene.add.image((n - 1) * 30, 38, 'snowball.flake').setScale(0.36));
    k.add(flakes);
    cells.push({ g, flakes, i, open });
    if (open) tappable(scene, k, cw, ch, () => onLevel(i));
    c.add(k);
    ui[`lv${i + 1}`] = { x: W / 2 + x, y: cy + y };
  });
  paintFlakes(diff);
  c.add(label(scene, 0, 230, tt('m.flakeRule'), 22, 0xdfe8f5));
  diffRow(scene, c, W / 2, cy + 292, tt, diff, (d) => { paintFlakes(d); onDiff(d); }, ui);
  const back = pill(scene, 0, 375, tt('m.modes'), onBack, { icon: '‹', width: 240, height: 68, fontSize: 27 });
  c.add(back);
  ui.back = { x: W / 2, y: cy + 375 };
  popIn(scene, c, cy);
  return { c, ui };
}

/** Level intro banner: number, name, goal lines. Disappears by itself. */
export function levelIntro(scene: Phaser.Scene, idx: number, name: string, lines: string[]): C {
  const cy = H / 2 - 60;
  const c = scene.add.container(W / 2, cy).setDepth(MENU_DEPTH);
  const h = 210 + lines.length * 40;
  c.add(panel(scene, 0, 0, 600, h, 0.7));
  c.add(label(scene, 0, -h / 2 + 46, name, 26, 0xdfe8f5));
  c.add(title(scene, 0, -h / 2 + 110, name, 64));
  (c.list[1] as Phaser.GameObjects.Text).setText(`${idx + 1} / ${LEVELS.length}`);
  lines.forEach((ln, i) => c.add(label(scene, 0, -h / 2 + 175 + i * 40, ln, i === 0 ? 30 : 25, i === 0 ? FOCAL.gold : FOCAL.snow)));
  popIn(scene, c, cy);
  return c;
}

export interface ResultOpts {
  head: string;
  lines: string[];
  flakes?: number;          // levels: 0..3 snowflakes
  big?: string;             // endless: the score
  record?: string;          // «Новый рекорд!» celebration text
  buttons: { key: string; text: string; fill: number; onTap: () => void }[];
}

/** In-scene result card (levels / endless). The core result card (stars) only appears when you leave. */
export function resultCard(scene: Phaser.Scene, o: ResultOpts, sparkle: (x: number, y: number, color: number) => void): { c: C; ui: UiMap } {
  const ui: UiMap = {};
  const cy = H / 2;
  const c = scene.add.container(W / 2, cy).setDepth(MENU_DEPTH);
  const shade = scene.add.rectangle(0, 0, W, H * 2, FOCAL.ink, 0.3).setInteractive();
  c.add(shade);
  c.add(panel(scene, 0, 0, 580, 560, 0.9));
  c.add(title(scene, 0, -210, o.head, 62));
  if (o.flakes !== undefined) {
    for (let i = 0; i < 3; i++) {
      const f = scene.add.image((i - 1) * 120, -95, 'snowball.flake').setScale(0.001).setTint(i < o.flakes ? FOCAL.gold : 0x5a6680);
      c.add(f);
      scene.time.delayedCall(300 + i * 220, () => {
        scene.tweens.add({ targets: f, scale: 1.4, angle: 60, duration: 420, ease: 'Back.easeOut' });
        if (i < (o.flakes ?? 0)) { audio.play('star', { pitch: 1 + i * 0.12 }); sparkle(W / 2 + (i - 1) * 120, cy - 95, FOCAL.gold); }
      });
    }
  }
  if (o.big !== undefined) {
    const t = scene.add.text(0, -105, o.big, { fontFamily: FONT_ROUND, fontSize: '92px', color: hex(FOCAL.gold), fontStyle: 'bold', stroke: hex(FOCAL.ink), strokeThickness: 8 }).setOrigin(0.5);
    c.add(t);
    if (o.record) {
      const r = scene.add.text(0, -30, '', { fontFamily: FONT_ROUND, fontSize: '40px', color: hex(0xffe9a8), fontStyle: 'bold', stroke: hex(FOCAL.beet), strokeThickness: 6 }).setOrigin(0.5).setScale(0);
      c.add(r);
      scene.time.delayedCall(500, () => {
        r.setText(o.record ?? '');
        scene.tweens.add({ targets: r, scale: 1, duration: 500, ease: 'Back.easeOut' });
        scene.tweens.add({ targets: r, angle: { from: -4, to: 4 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 500 });
        audio.play('magic', { volume: 0.5 }); audio.play('chime', { volume: 0.4 });
        for (let k = 0; k < 4; k++) scene.time.delayedCall(k * 180, () => sparkle(W / 2 + (k - 1.5) * 120, cy - 60 - (k % 2) * 40, k % 2 ? FOCAL.gold : 0xffffff));
      });
    }
  }
  o.lines.forEach((ln, i) => c.add(label(scene, 0, 20 + i * 44 + (o.record ? 24 : 0), ln, i === 0 ? 30 : 26)));
  const n = o.buttons.length, bw = n === 3 ? 170 : 230;
  o.buttons.forEach((b, i) => {
    const x = (i - (n - 1) / 2) * (bw + 14);
    c.add(pill(scene, x, 200, b.text, b.onTap, { fill: b.fill, alpha: 1, width: bw, fontSize: 27 }));
    ui[b.key] = { x: W / 2 + x, y: cy + 200 };
  });
  popIn(scene, c, cy);
  return { c, ui };
}

function popIn(scene: Phaser.Scene, c: C, y: number): void {
  c.setAlpha(0).setY(y + 30);
  scene.tweens.add({ targets: c, alpha: 1, y, duration: 380, ease: 'Back.easeOut' });
}
