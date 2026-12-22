import Phaser from 'phaser';
import { dayKey } from '../../core/clock';
import { makeDraggable } from '../../core/input';
import { store } from '../../core/save';
import { FOCAL, H, W, lerpColor } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { BOWL, newTag } from '../pelmeni/kit';
import { cookieKey, paintDeco, paintFinaleArt, paintFinished } from './art';
import type { Img } from './dough';
import { plainDeco } from './orders';
import { COLOR_RUN, ICING, colorsFor, enc, holeOf, inside, isCookie, simplify, type Cookie, type P } from './shapes';
import { SheetScene, type Baked } from './sheet';

/**
 * ПРЯНИКИ. dough.ts: melt, mix, spices, knead, chill → sheet.ts: roll, cut, bake → here: decorate (icing, fill, dip,
 * sprinkles, dragées, family orders) and the finish: hang a cookie on the tree or pack a gift box. See README.md.
 */

const NCOOK = 3;
/** Most cookies you can decorate (and save) in one run. */
const MAXDECO = 5;
/** Icing is piped 56 units above the finger so the line isn't hidden under it. */
const TIP = 56;
/** Max numbers stored per cookie (keeps the save small). */
const MAX_NUMS = 1500;

type Tool = { kind: 'icing'; color: number } | { kind: 'spr' } | { kind: 'drg' };
/** What the hub draws. Older saves only had `day` and `cookies`. */
export interface PryanikiState { day: string; cookies: Cookie[]; tree?: Cookie[]; box?: boolean }

export default class PryanikiScene extends SheetScene {
  private cookies: Cookie[] = [];
  private done: Img[] = [];
  private leftover: Baked[] = [];
  protected reset(): void { super.reset(); this.cookies = []; this.done = []; this.leftover = []; }

  // ───────────────────────── 5. decorate ─────────────────────────
  protected startDecorate(tray: Phaser.GameObjects.Container): void {
    this.setStep(5);
    this.time.delayedCall(700, () => paintFinaleArt(this));
    // cookies somebody asked for come first, then the best baked of each other shape
    const rank = (c: Baked) => (this.orders.some((r) => r.o.s === c.id) ? 0 : 1) + Math.abs(c.b - 92) / 100;
    const sorted = [...this.baked].sort((a, b) => rank(a) - rank(b));
    const firsts = sorted.filter((c, i) => sorted.findIndex((q) => q.id === c.id) === i);
    const queue = [...firsts, ...sorted.filter((c) => !firsts.includes(c))].slice(0, MAXDECO);
    const blank = (i: number): Cookie => ({ s: queue[i].id, b: queue[i].b, i: [], sp: [], d: [] });
    const dsc = Phaser.Math.Clamp(this.bh / 528, 1, 1.25);
    const R = 160 * dsc;
    const cx = W / 2, cy = this.T + this.bh * 0.35;
    const colors = colorsFor(this.runNo);
    const nextY = Math.min(H - 60, this.T + this.bh * 1.08), rowB = nextY - 101, rowA = rowB - 90;

    // tray shrinks to the bottom-left as a "to do" shelf; the cookie being decorated comes up big
    this.tweens.add({ targets: tray, alpha: 0, y: '+=200', duration: 500, ease: 'Cubic.easeIn', onComplete: () => tray.destroy() });
    const shadowImg = this.add.ellipse(cx, cy + R * 0.95, R * 1.5, R * 0.22, 0x5e3b27, 0.16).setDepth(25);
    const cookieImg = this.add.image(cx, cy, cookieKey(this, queue[0].id, queue[0].b / 100)).setScale(dsc).setDepth(26);
    const ct = this.textures.exists('pryaniki.deco') ? this.textures.get('pryaniki.deco') as Phaser.Textures.CanvasTexture : this.textures.createCanvas('pryaniki.deco', 360, 360);
    cookieImg.setAlpha(0).setScale(dsc * 0.6);
    this.tweens.add({ targets: cookieImg, alpha: 1, scale: dsc, duration: 500, delay: 350, ease: 'Back.easeOut' });
    const decoImg = this.add.image(cx, cy, 'pryaniki.deco').setScale(dsc).setDepth(27);
    const bag = this.add.image(cx, cy, `pryaniki.bag.0`).setOrigin(16 / 130, 160 / 170).setDepth(950).setVisible(false);

    let idx = 0;
    let cur: Cookie = blank(0);
    const history: ('i' | 'sp' | 'd' | 'f' | 'dp')[] = [];
    let dirty = true;
    let tool: Tool = { kind: 'icing', color: 0 };
    let fillArmed = false;
    const fillPrev: (number | undefined)[] = [];
    const dipPrev: Cookie['dp'][] = [];
    const size = () => cur.i.reduce((a, s) => a + s.length, 0) + cur.sp.length + cur.d.length;
    const repaint = () => {
      if (!ct) return;
      const c = ct.getContext();
      c.clearRect(0, 0, 360, 360);
      paintDeco(c, cur, 180, 180, 160);
      ct.refresh();
    };
    this.stepUpdate = () => { if (dirty) { dirty = false; repaint(); } };

    // tool buttons
    const toolDefs: { id: string; tool?: Tool; icon: string; scale: number }[] = [
      ...colors.map((c) => ({ id: `icing${c}`, tool: { kind: 'icing', color: c } as Tool, icon: `pryaniki.bag.${c}`, scale: 0.44 })),
      { id: 'spr', tool: { kind: 'spr' }, icon: 'pryaniki.sprJar', scale: 0.62 },
      { id: 'drg', tool: { kind: 'drg' }, icon: 'pryaniki.drgDish', scale: 0.62 },
      { id: 'fill', icon: '', scale: 1 },
      { id: 'dip', icon: 'pryaniki.bowlFront', scale: 0.26 },
      { id: 'undo', icon: '', scale: 1 },
    ];
    const BR = 40, nc = colors.length, nt = toolDefs.length - nc;
    const ring = this.add.graphics().setDepth(41);
    const lab = { fontFamily: 'Nunito, sans-serif', fontSize: '21px', fontStyle: 'bold', color: '#fff6e6', stroke: '#5e3b27', strokeThickness: 5 };
    const btns = toolDefs.map((t, i) => {
      const top = i < nc;
      const x = W / 2 + (top ? i - (nc - 1) / 2 : i - nc - (nt - 1) / 2) * 104, toolsY = top ? rowA : rowB;
      const g = this.add.graphics().setDepth(40);
      g.fillStyle(0x5e3b27, 0.25).fillCircle(x, toolsY + 4, BR);
      g.fillStyle(FOCAL.cream, 1).fillCircle(x, toolsY, BR);
      const objs: Phaser.GameObjects.GameObject[] = [g];
      if (t.id === 'fill') {
        // paint bucket: tilted tub with a handle and a drip
        g.lineStyle(4, 0x8a5a3c, 1).beginPath().arc(x, toolsY - 6, 15, Math.PI * 1.1, Math.PI * 1.9).strokePath();
        g.fillStyle(0x8a5a3c, 1).fillRoundedRect(x - 17, toolsY - 8, 34, 26, 5);
        g.fillStyle(0xe0505a, 1).fillEllipse(x, toolsY - 8, 34, 9);
        g.fillStyle(0xe0505a, 1).fillCircle(x + 20, toolsY + 14, 4);
        objs.push(this.add.text(x, toolsY + BR - 2, this.tt('fill'), lab).setOrigin(0.5).setDepth(43));
      } else if (t.icon) objs.push(this.add.image(x, toolsY, t.icon).setScale(t.scale).setDepth(42));
      else objs.push(this.add.text(x, toolsY, '↶', { fontFamily: 'Nunito, sans-serif', fontSize: '44px', fontStyle: 'bold', color: '#8a5a3c' }).setOrigin(0.5).setDepth(42));
      if (t.id === 'dip') {
        g.fillStyle(0xe0505a, 1).fillEllipse(x, toolsY - 14, 66, 15);
        objs.push(this.add.text(x, toolsY + BR - 2, this.tt('dip'), lab).setOrigin(0.5).setDepth(43));
      }
      if (this.runNo > 0 && t.tool?.kind === 'icing' && COLOR_RUN[t.tool.color] === this.runNo) objs.push(newTag(this, x + 30, toolsY - 38, this.tt('newTag')));
      return { ...t, x, y: toolsY, objs };
    });
    // glaze dip: a bowl slides in under the cookie, drag the cookie down into it
    let dip: { objs: (Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform)[]; off: number; y0: number | null } | null = null;
    const surf = cy + R * 1.12;
    const placeDip = (off: number) => {
      const vis = off > 0 ? Phaser.Math.Clamp((surf - (cy + off)) / dsc + 180, 0, 360) : 360;
      for (const o of [cookieImg, decoImg]) { o.y = cy + off; if (vis < 360) o.setCrop(0, 0, 360, vis); else o.setCrop(); }
    };
    const closeDip = () => {
      if (!dip) return;
      const objs = dip.objs;
      dip = null;
      this.tweens.add({ targets: objs, y: '+=700', duration: 350, ease: 'Cubic.easeIn', onComplete: () => objs.forEach((o) => o.destroy()) });
      shadowImg.setVisible(true); placeDip(0); selectRing();
    };
    const openDip = () => {
      const col = ICING[tool.kind === 'icing' ? tool.color : 0], bs = 1.6 * dsc;
      const g = this.add.graphics({ x: cx, y: surf }).setDepth(25);
      g.fillStyle(lerpColor(col, 0x3a2418, 0.25)).fillEllipse(0, 0, 252 * bs, 54 * bs); g.fillStyle(col).fillEllipse(0, 3, 244 * bs, 48 * bs);
      g.fillStyle(0xffffff, 0.4).fillEllipse(-60 * bs, -8 * bs, 80 * bs, 9 * bs);
      const o = [0.5, 0.5].map((_, i) => this.add.image(cx, surf, i ? 'pryaniki.bowlFront' : 'pryaniki.bowlBack').setOrigin(0.5, BOWL.rimY / BOWL.h).setScale(bs).setDepth(i ? 39 : 24));
      dip = { objs: [...o, g], off: 0, y0: null };
      for (const q of dip.objs) { q.y += 700; this.tweens.add({ targets: q, y: q.y - 700, duration: 350, ease: 'Back.easeOut' }); }
      shadowImg.setVisible(false);
      this.info = { ...this.info, dipping: true };
      this.say('dipHint'); this.sfx('whoosh', { volume: 0.25 });
    };
    const selectRing = () => {
      const b = btns.find((q) => q.tool && JSON.stringify(q.tool) === JSON.stringify(tool));
      ring.clear();
      if (b) ring.lineStyle(5, FOCAL.gold, 1).strokeCircle(b.x, b.y, BR + 4);
      const f = btns.find((q) => q.id === (fillArmed ? 'fill' : dip ? 'dip' : ''));
      if (f) ring.lineStyle(5, 0xffffff, 1).strokeCircle(f.x, f.y, BR + 4);
    };
    selectRing();

    const need = Math.min(NCOOK, queue.length);
    const nextBtn: Pill = pill(this, W / 2, nextY, this.tt('next'), () => nextCookie(false), { fill: FOCAL.pine, alpha: 1, width: 300 });
    const doneBtn: Pill = pill(this, W / 2 + 165, nextY, this.tt('finish'), () => nextCookie(true), { fill: FOCAL.pine, alpha: 1, width: 300 }).setVisible(false) as Pill;
    const layoutBtns = () => {
      const last = idx + 1 >= queue.length, enough = idx + 1 >= need;
      nextBtn.setVisible(!last); doneBtn.setVisible(enough);
      nextBtn.setLabel(this.tt(enough ? 'oneMore' : 'next'));
      nextBtn.x = enough ? W / 2 - 165 : W / 2; doneBtn.x = last ? W / 2 : W / 2 + 165;
    };
    layoutBtns();
    const publish = () => {
      this.info = {
        ...this.info, dipping: !!dip, cookie: idx, total: queue.length, cx, cy, R, tipOff: TIP, shape: cur.s,
        tools: btns.map((b) => ({ id: b.id, x: b.x, y: b.y })), nextX: nextBtn.x, nextY: nextBtn.y, doneX: doneBtn.visible ? doneBtn.x : undefined, surf,
        items: { f: cur.f ?? -1, i: cur.i.length, sp: cur.sp.length / 3, d: cur.d.length / 2, dp: cur.dp?.[0] ?? -1 },
      };
      this.checkOrders(cur);
    };
    const intro = () => {
      const ord = this.orders.find((r) => !r.done && r.o.s === cur.s);
      if (ord) this.say('orderNow', { o: this.tt(`o_${ord.o.id}`) }); else this.say('decorate', { n: idx + 1 });
      for (const r of this.orders) r.card.setAlpha(r === ord || r.done ? 1 : 0.6);
      publish();
    };
    intro();
    this.busy = false;
    this.time.delayedCall(4200, () => { if (this.step === 5 && idx === 0 && history.length > 0) this.say('tools'); });

    const norm = (x: number, y: number): P => [(x - cx) / R, (y - cy) / R];
    const isIn = (p: P) => inside(cur.s, p[0] * 0.97, p[1] * 0.97);
    // icing may overshoot the edge a bit (it is clipped to the cookie when painted)
    const nearIn = (p: P) => inside(cur.s, p[0] * 0.88, p[1] * 0.88);

    // drawing
    let stroke: number[] | null = null;
    let raw: P[] = [];
    let downAt: { x: number; y: number } | null = null;
    let moved = 0, lastSfx = 0;
    const endStroke = () => {
      if (!stroke) return;
      if (raw.length) {
        const simp = simplify(raw);
        stroke.length = 1;
        for (const [x, y] of simp) stroke.push(enc(x), enc(y));
      }
      if (stroke.length < 3) { cur.i.pop(); history.pop(); }
      stroke = null; raw = [];
      dirty = true;
    };
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.step !== 5 || this.busy) return;
      downAt = { x: p.x, y: p.y }; moved = 0;
      const b = btns.find((q) => Math.abs(q.x - p.x) < 50 && Math.abs(q.y - p.y) < 45);
      if (dip && (!b || p.y < surf + 60)) { if (Math.abs(p.x - cx) < R * 1.3 && p.y < surf + 90) dip.y0 = p.y; return; }
      if (b) {
        downAt = null;
        this.sfx('tap');
        this.juice.pop(b.objs[1] as Phaser.GameObjects.Image, 0.15);
        if (b.id === 'undo') {
          const last = history.pop();
          if (last === 'i') cur.i.pop();
          else if (last === 'sp') cur.sp.splice(-15);
          else if (last === 'd') cur.d.splice(-2);
          else if (last === 'f') cur.f = fillPrev.pop();
          else if (last === 'dp') cur.dp = dipPrev.pop();
          if (last) { this.sfx('peel', { volume: 0.4 }); dirty = true; publish(); }
          return;
        }
        if (b.id === 'dip') { fillArmed = false; if (tool.kind !== 'icing') tool = { kind: 'icing', color: 0 }; if (dip) closeDip(); else openDip(); selectRing(); return; }
        const redip = !!dip && b.tool?.kind === 'icing';
        closeDip();
        if (b.id === 'fill') {
          fillArmed = !fillArmed;
          if (fillArmed && tool.kind !== 'icing') tool = { kind: 'icing', color: 0 };
          if (fillArmed) this.say('fillHint');
          selectRing(); return;
        }
        if (b.tool) {
          tool = b.tool;
          if (tool.kind !== 'icing') fillArmed = false;
          selectRing(); if (tool.kind === 'icing') bag.setTexture(`pryaniki.bag.${tool.color}`);
          if (redip) openDip();
        }
        return;
      }
      if (fillArmed) return; // fill happens on release (a tap on the cookie)
      if (tool.kind !== 'icing') return;
      const tip = { x: p.x, y: p.y - TIP };
      if (Math.hypot(tip.x - cx, tip.y - cy) > R * 1.3) return;
      bag.setPosition(tip.x, tip.y).setVisible(true).setScale(0.9);
      if (size() > MAX_NUMS) return;
      stroke = [tool.color];
      cur.i.push(stroke); history.push('i');
      raw = [];
      const q = norm(tip.x, tip.y);
      if (nearIn(q)) raw.push(q);
      stroke.length = 1;
      for (const [x, y] of raw) stroke.push(enc(x), enc(y));
      dirty = true;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.step !== 5 || !p.isDown || !downAt) return;
      if (dip) {
        if (dip.y0 === null) return;
        const was = dip.off;
        dip.off = Phaser.Math.Clamp(p.y - dip.y0, 0, R * 1.16);
        placeDip(dip.off);
        if (was < R * 0.2 && dip.off >= R * 0.2) this.sfx('drop', { volume: 0.5 });
        return;
      }
      moved = Math.max(moved, Math.hypot(p.x - downAt.x, p.y - downAt.y));
      if (!stroke || tool.kind !== 'icing') return;
      const tip = { x: p.x, y: p.y - TIP };
      bag.setPosition(tip.x, tip.y);
      const q = norm(tip.x, tip.y);
      if (!nearIn(q)) {
        if (raw.length) { // leave the cookie: finish this stroke, a new one starts when the tip comes back
          const color = stroke[0];
          endStroke();
          stroke = [color]; cur.i.push(stroke); history.push('i');
        }
        return;
      }
      const l = raw[raw.length - 1];
      if (l && Math.hypot(q[0] - l[0], q[1] - l[1]) < 0.02) return;
      if (l) { // fill in fast swipes so there are no gaps
        const dist = Math.hypot(q[0] - l[0], q[1] - l[1]), steps = Math.floor(dist / 0.05);
        for (let k = 1; k <= steps; k++) {
          const t = k / (steps + 1);
          raw.push([l[0] + (q[0] - l[0]) * t, l[1] + (q[1] - l[1]) * t]);
        }
      }
      raw.push(q);
      stroke.push(enc(q[0]), enc(q[1]));
      dirty = true;
      const now = this.time.now;
      if (now - lastSfx > 220) { lastSfx = now; this.sfx('squish', { volume: 0.18, pitch: 1.5 + Math.random() * 0.3 }); }
      if (size() > MAX_NUMS) endStroke();
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.step !== 5 || !downAt) return;
      const tap = moved < 10;
      downAt = null;
      if (dip) {
        const off = dip.off;
        dip.y0 = null;
        if (off < R * 0.22) { placeDip(0); dip.off = 0; return; }
        dipPrev.push(cur.dp); history.push('dp');
        cur.dp = [tool.kind === 'icing' ? tool.color : 0, enc((surf - cy - off) / R)];
        repaint();
        this.busy = true;
        this.sfx('squish', { volume: 0.5, pitch: 0.7 });
        const st = { o: off };
        this.tweens.add({ targets: st, o: 0, duration: 520, ease: 'Cubic.easeInOut', onUpdate: () => placeDip(st.o), onComplete: () => {
          this.juice.puff(cx, surf, ICING[cur.dp?.[0] ?? 0], 8); this.sfx('drop', { volume: 0.4, pitch: 1.3 }); this.juice.sparkle(cx, cy + R * 0.5, 0xffffff, 8);
          closeDip(); this.busy = false; publish();
        } });
        return;
      }
      bag.setVisible(false);
      if (fillArmed && tap && tool.kind === 'icing') {
        const q = norm(p.x, p.y);
        if (!nearIn(q)) { if (Math.hypot(q[0], q[1]) < 1.4) this.juice.wobble(cookieImg, 3); return; }
        fillPrev.push(cur.f); history.push('f');
        cur.f = tool.color;
        fillArmed = false; selectRing();
        this.sfx('squish', { volume: 0.5, pitch: 0.9 });
        this.juice.sparkle(p.x, p.y, 0xffffff, 6);
        dirty = true; publish();
        return;
      }
      if (tool.kind === 'icing') {
        if (stroke) {
          if (tap && raw.length) { stroke.length = 1; stroke.push(enc(raw[0][0]), enc(raw[0][1])); raw = []; this.sfx('squish', { volume: 0.35, pitch: 1.6 }); }
          endStroke();
        }
        publish();
        return;
      }
      if (!tap || size() > MAX_NUMS) return;
      const q = norm(p.x, p.y);
      if (!isIn(q)) { if (Math.hypot(q[0], q[1]) < 1.3) this.juice.wobble(cookieImg, 3); return; }
      if (tool.kind === 'spr') {
        let added = 0;
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2, d = 0.03 + Math.random() * 0.11;
          const s: P = [q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d];
          if (!isIn(s)) continue;
          cur.sp.push(enc(s[0]), enc(s[1]), Math.floor(Math.random() * 6));
          added++;
        }
        while (added < 5) { cur.sp.push(enc(q[0]), enc(q[1]), added); added++; }
        history.push('sp');
        this.sfx('sand', { volume: 0.5 });
      } else {
        cur.d.push(enc(q[0]), enc(q[1]));
        history.push('d');
        this.sfx('clink', { volume: 0.35, pitch: 1.6 + Math.random() * 0.3 });
        this.juice.sparkle(p.x, p.y, 0xffffff, 4);
      }
      dirty = true;
      publish();
    });

    const nextCookie = (done: boolean) => {
      if (this.busy || this.step !== 5) return;
      closeDip();
      endStroke();
      this.busy = true;
      repaint();
      this.checkOrders(cur, true);
      this.cookies.push(cur);
      const fly = this.add.image(cx, cy, paintFinished(this, `pryaniki.done.${idx}`, cur)).setScale(dsc).setDepth(60);
      this.sfx('chime', { volume: 0.5 });
      this.juice.sparkle(cx, cy, FOCAL.gold, 12);
      this.done.push(fly);
      this.tweens.add({ targets: fly, x: 436 + idx * 48, y: this.T - 40, scale: 0.16, duration: 600, ease: 'Cubic.easeInOut' });
      idx++;
      if (done || idx >= queue.length) {
        this.stepUpdate = undefined;
        this.leftover = [...queue.slice(idx), ...sorted.filter((c) => !queue.includes(c))];
        for (const b of btns) for (const o of b.objs) this.tweens.add({ targets: o, alpha: 0, duration: 300 });
        this.tweens.add({ targets: [ring, nextBtn, doneBtn, cookieImg, decoImg, shadowImg], alpha: 0, duration: 300, onComplete: () => { nextBtn.destroy(); doneBtn.destroy(); } });
        for (const r of this.orders) this.tweens.add({ targets: r.card, x: -260, duration: 400, delay: 500 });
        this.marks.deco = this.cookies.filter((c) => c.f !== undefined || c.dp || c.i.length + c.sp.length + c.d.length > 0).length / this.cookies.length;
        this.time.delayedCall(700, () => this.finale());
        return;
      }
      cur = blank(idx);
      history.length = 0; fillPrev.length = 0; dipPrev.length = 0;
      cookieImg.setTexture(cookieKey(this, cur.s, cur.b / 100));
      repaint();
      cookieImg.setScale(dsc * 0.6); decoImg.setScale(dsc * 0.6);
      this.tweens.add({ targets: [cookieImg, decoImg], scale: dsc, duration: 420, ease: 'Back.easeOut', onComplete: () => { this.busy = false; } });
      layoutBtns();
      intro();
    };
  }

  // ───────────────────────── 6. finish: tree or gift box ─────────────────────────
  private finale(): void {
    this.setStep(6);
    this.busy = true;
    const py = this.T + this.bh * 0.42, ps = this.sc;
    const plate = this.add.image(W / 2, py + 700, 'pryaniki.plate').setScale(ps * 1.15).setDepth(20);
    this.tweens.add({ targets: plate, y: py, duration: 600, ease: 'Back.easeOut' });
    const n = this.done.length;
    const home = this.done.map((_, i) => ({ x: W / 2 + (i - (n - 1) / 2) * (n > 3 ? 108 : 150) * ps, y: py - 20 - (i % 2 ? 26 : 0) * ps }));
    this.done.forEach((img, i) => this.time.delayedCall(400 + i * 180, () => {
      img.setDepth(30 + i);
      this.juice.arcTo(img, home[i].x, home[i].y, 140, 500, () => { this.sfx('thud', { volume: 0.35, pitch: 1.3 }); this.juice.sparkle(img.x, img.y, FOCAL.gold, 8); });
      this.tweens.add({ targets: img, scale: (n > 3 ? 0.36 : 0.44) * ps, angle: (i % 3 - 1) * 7, duration: 500 });
    }));
    this.time.delayedCall(1300 + n * 180, () => {
      this.busy = false;
      this.sub = 'choose';
      this.say('choose');
      const y = this.T + this.bh * 0.84;
      const btns = (['tree', 'box'] as const).map((k, i) => pill(this, W / 2 + (i ? 170 : -170), y, this.tt(k === 'tree' ? 'toTree' : 'toBox'), () => {
        if (this.sub !== 'choose') return;
        this.sub = '';
        btns.forEach((b) => b.setVisible(false));
        this.time.delayedCall(300, () => { btns.forEach((b) => b.destroy()); if (k === 'tree') this.pickForTree(plate); else this.packBox(plate); });
      }, { fill: i ? FOCAL.ornamentRed : FOCAL.pine, alpha: 1, width: 320, height: 96 }));
      this.info = { ...this.info, treeX: btns[0].x, boxX: btns[1].x, chooseY: y };
    });
  }

  private pickForTree(plate: Img): void {
    this.sub = 'pick';
    this.say('pick');
    this.info = { ...this.info, picks: this.done.map((d) => ({ x: d.x, y: d.y })) };
    this.taps.set((x, y) => {
      const i = this.done.reduce((b, d, k) => (Math.hypot(d.x - x, d.y - y) < Math.hypot(this.done[b].x - x, this.done[b].y - y) ? k : b), 0);
      const img = this.done[i];
      if (Math.hypot(img.x - x, img.y - y) > 110) return;
      this.taps.set(undefined);
      this.sfx('pop');
      this.tweens.add({ targets: [plate, ...this.done.filter((d) => d !== img)], y: '+=900', duration: 500, ease: 'Cubic.easeIn' });
      this.ribbon(img, i);
    });
  }

  /** Thread the ribbon through the hole, tie it with a tap, hang the cookie on a branch. */
  private ribbon(img: Img, idx: number): void {
    const s = 0.8 * this.sc, cx = W / 2, cy = this.T + this.bh * 0.42;
    const [nx, ny] = holeOf(this.cookies[idx].s);
    const hx = nx * 160, hy = ny * 160;
    const g = this.add.graphics(), hole = this.add.graphics();
    const drawHole = (r: number) => { hole.clear(); hole.fillStyle(0x3a2418).fillCircle(hx, hy, r); hole.lineStyle(4, 0xe8b878, 0.8).beginPath().arc(hx, hy, r + 1, 0.2, 2.9).strokePath(); };
    const box = this.add.container(img.x, img.y).setDepth(60).setScale(img.scale);
    this.tweens.killTweensOf(img);
    box.add([img.setPosition(0, 0).setScale(1).setAngle(0), hole, g]);
    this.tweens.add({ targets: box, x: cx, y: cy, scale: s, duration: 500, ease: 'Back.easeOut', onComplete: () => {
      drawHole(13); this.sfx('pop', { volume: 0.5, pitch: 0.8 }); this.juice.puff(cx + hx * s, cy + hy * s, 0xcd8a45, 8);
      this.sub = 'thread';
      this.say('thread');
      const sx = W / 2 + 190, sy = this.T + this.bh * 0.86;
      const spool = this.add.image(sx, sy, 'pryaniki.spool').setDepth(70).setScale(1.1);
      const line = this.add.graphics().setDepth(65);
      const w = { x: cx + hx * s, y: cy + hy * s };
      this.info = { ...this.info, item: { x: sx, y: sy }, target: w };
      const trail = (x: number, y: number) => { line.clear(); line.lineStyle(9, 0xa8303c).lineBetween(sx, sy, x, y); line.lineStyle(5, 0xe86a72).lineBetween(sx, sy - 2, x, y - 2); };
      makeDraggable(this, spool, { liftY: 30, onPick: () => this.sfx('tap'), onMove: trail, onDrop: (x, y) => {
        if (Math.hypot(x - w.x, y - w.y) > 85) { line.clear(); return false; }
        spool.disableInteractive(); line.destroy();
        this.sfx('whoosh', { volume: 0.3 });
        this.tweens.add({ targets: spool, alpha: 0, scale: 0.3, duration: 250, onComplete: () => spool.destroy() });
        const loop = (k: number, bow: boolean) => {
          g.clear();
          for (const [lw, col] of [[11, 0xa8303c], [6, 0xe86a72]]) { g.lineStyle(lw, col); g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - 34 * (1 - k * 0.7), hy - 120 - 70 * k); g.moveTo(hx, hy); g.lineTo(hx + 34 * (1 - k * 0.7), hy - 120 - 70 * k); g.strokePath(); }
          if (bow) { for (const q of [-1, 1]) { g.fillStyle(0xa8303c).fillEllipse(hx + q * 30, hy - 42, 58, 34); g.fillStyle(0xe86a72).fillEllipse(hx + q * 31, hy - 45, 46, 22); } g.fillStyle(0xd8434e).fillCircle(hx, hy - 43, 13); }
        };
        loop(0, false);
        this.sub = 'tie'; this.say('tie');
        this.info = { ...this.info, item: { x: cx, y: cy } };
        this.taps.set((x2, y2) => {
          if (Math.hypot(x2 - cx, y2 - cy) > 240) return;
          this.taps.set(undefined);
          loop(1, true); this.sfx('pop'); this.juice.sparkle(w.x, w.y - 40, FOCAL.gold, 12);
          this.wait(500, () => hang());
        });
        return true;
      } });
    } });
    const hang = () => {
      const by = this.T - 120;
      const branch = this.add.image(-720, by, 'pryaniki.branch').setOrigin(0, 0.4).setDepth(40);
      this.tweens.add({ targets: branch, x: -10, duration: 600, ease: 'Back.easeOut' });
      const tx = 420, tyy = by + 110 + 150 * s;
      this.tweens.add({ targets: box, y: this.T + this.bh * 0.66, scale: s * 0.8, duration: 500 });
      this.time.delayedCall(650, () => {
        this.sub = 'hang'; this.say('hang');
        this.info = { ...this.info, item: { x: box.x, y: box.y }, target: { x: tx, y: tyy } };
        box.setSize(340, 360);
        makeDraggable(this, box, { onPick: () => this.sfx('tap'), onDrop: (x, y) => {
          if (Math.abs(x - tx) > 260 || y > tyy + 170) return false;
          box.disableInteractive();
          this.sfx('bell', { volume: 0.4 });
          this.tweens.add({ targets: box, x: tx, y: tyy, duration: 260, onComplete: () => { this.juice.sway(box, 5, 1300); this.juice.sparkle(tx, tyy, FOCAL.gold, 18); } });
          this.say('hung');
          this.end([this.cookies[idx]], false);
          return true;
        } });
      });
    };
  }

  /** Tissue → every cookie → lid → bow, each dragged into the same box. */
  private packBox(plate: Img): void {
    const s = this.sc, bx = W / 2, by = this.T + this.bh * 0.36;
    const back = this.add.image(bx, by + 700, 'pryaniki.boxBack').setScale(s).setDepth(22);
    const front = this.add.image(bx, by + 118 * s + 700, 'pryaniki.boxFront').setScale(s).setDepth(40);
    this.tweens.add({ targets: [back, front], y: '-=700', duration: 550, ease: 'Back.easeOut' });
    const iy = this.T + this.bh * 0.84;
    this.tweens.add({ targets: plate, y: iy + 20, scale: s, duration: 450 });
    const n = this.done.length;
    this.done.forEach((d, i) => { this.tweens.killTweensOf(d); d.setDepth(30 + i); this.tweens.add({ targets: d, x: W / 2 + (i - (n - 1) / 2) * 90 * s, y: iy, scale: 0.28 * s, duration: 450 }); });
    // the cookies you didn't decorate: grandma outlined them, they are already in the box
    const extra = this.leftover.slice(0, 3);
    let packed = 0;
    const drag = (img: Img, sub: string, end: { x: number; y: number; scale: number; depth: number; angle?: number }, sound: string, then: () => void) => {
      this.sub = sub;
      this.info = { ...this.info, item: { x: img.x, y: img.y }, target: { x: bx, y: by } };
      makeDraggable(this, img, { onPick: () => this.sfx('tap'), onDrop: (x, y) => {
        if (Math.abs(x - bx) > 250 * s || Math.abs(y - by) > 210 * s) return false;
        img.disableInteractive();
        this.sub = '';
        this.time.delayedCall(170, () => { this.tweens.killTweensOf(img); img.setDepth(end.depth); this.tweens.add({ targets: img, x: end.x, y: end.y, scale: end.scale, angle: end.angle ?? 0, duration: 260, ease: 'Back.easeOut', onComplete: () => { this.sfx(sound, { volume: 0.5 }); this.juice.sparkle(end.x, end.y, FOCAL.gold, 7); then(); } }); });
        return true;
      } });
    };
    const incoming = (key: string, scale: number, then: (i: Img) => void) => {
      const img = this.add.image(W / 2, iy + 400, key).setScale(scale).setDepth(80);
      this.tweens.add({ targets: img, y: iy, duration: 420, ease: 'Back.easeOut', onComplete: () => then(img) });
    };
    const inBox: Img[] = [];
    const next = () => {
      if (packed < n) {
        const i = packed++;
        this.say('pack');
        drag(this.done[i], 'pack', { x: bx + (i - (n - 1) / 2) * 62 * s, y: by - 6 + (i % 2) * 18, scale: 0.34 * s, depth: 32 + i, angle: (i % 3 - 1) * 12 }, 'paper', next);
        inBox.push(this.done[i]);
        return;
      }
      this.tweens.add({ targets: plate, alpha: 0, y: '+=300', duration: 300 });
      this.say('lid');
      incoming('pryaniki.lid', s, (lid) => drag(lid, 'lid', { x: bx, y: by + 22 * s, scale: s, depth: 50 }, 'thud', () => {
        inBox.forEach((o) => o.setVisible(false));
        this.say('bow');
        incoming('pryaniki.bow', s, (bow) => drag(bow, 'bow', { x: bx, y: by - 40 * s, scale: 1.15 * s, depth: 55 }, 'sparkle', () => { this.say('packed'); this.sfx('jingle', { volume: 0.4 }); this.juice.sparkle(bx, by, FOCAL.gold, 24); this.end([], true); }));
      }));
    };
    this.time.delayedCall(600, () => {
      this.say('tissue');
      incoming('pryaniki.tissue', 1.05 * s, (tis) => drag(tis, 'tissue', { x: bx, y: by + 8 * s, scale: 1.05 * s, depth: 24 }, 'paper', () => {
        extra.forEach((c, i) => { const im = this.add.image(bx + (i - (extra.length - 1) / 2) * 96 * s, by - 20 * s, paintFinished(this, `pryaniki.extra.${i}`, plainDeco(c.id, c.b), 1, 60)).setScale(0).setDepth(26); inBox.push(im); this.tweens.add({ targets: im, scale: 0.85 * s, duration: 300, delay: i * 90, ease: 'Back.easeOut' }); });
        inBox.push(tis);
        next();
      }));
    });
  }

  private end(tree: Cookie[], box: boolean): void {
    this.sub = 'end';
    const prev = (store.chore('pryaniki').state ?? {}) as Partial<PryanikiState>;
    const old = (Array.isArray(prev.tree) ? prev.tree : []).filter(isCookie);
    const state: PryanikiState = { day: dayKey(), cookies: this.cookies, tree: [...old, ...tree].slice(-3), box };
    this.wait(1900, () => this.complete({ quality: this.quality() }, state));
  }

  private quality(): number {
    const w: Record<string, number> = { melt: 0.12, spice: 0.12, roll: 0.14, cut: 0.17, bake: 0.27, deco: 0.18 };
    const bonus = this.orders.filter((r) => r.done).length * 0.06;
    const q = Object.entries(w).reduce((a, [k, v]) => a + v * (this.marks[k] ?? 0.7), 0) + bonus;
    this.info = { ...this.info, quality: q, bonus };
    return Math.min(1, q);
  }
}
