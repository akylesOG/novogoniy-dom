import Phaser from 'phaser';
import { applyCinematicLook } from '../../core/look';
import { FONT_TITLE, FONT_UI, H, W } from '../../core/style';
import { addForest, addOwl, blob, bury, glassButton, glassLabel, lightKid, mix, paintBush, paintStump, rgba, shedSnow } from '../../forest';
import { createKid } from '../../kid';
import { T, addTex, bake, birdTex, buzz, coneTex, createForester, eyesTex, nestTex, squirrelTex } from './art';
import type ForestTreeScene from './Scene';
import { judge, paintSpec, type TreeSpec } from './trees';

type Img = Phaser.GameObjects.Image;
/** pixels per metre: every tree fits under the top bar, also on short screens */
export const PXM = Math.min(235, (H * 0.7 - 262) / 3.15);
interface Cand { t: TreeSpec; x: number; box: Phaser.GameObjects.Container; bands: Img[]; w: number; h: number; heart: { x: number; y: number }; eyes?: Img; known: boolean; a: number; va: number; want: number; left: number }

/** STAGE 1 — the glade. tap a tree → walk to it; swipe across it → shake the snow off; the pole stands beside it; tap the eyes → who is there? */
export function buildGlade(s: ForestTreeScene): void {
  const R = s.run, n = R.grove.length, GAP = 440, X0 = 640, width = X0 + GAP * (n - 1) + 380, B = Math.round(H * 0.7), walkY = B + 78, bx = (i: number) => X0 + GAP * i;
  const F = addForest(s, {
    id: 'foresttree', seed: 21, width, ground: B - 34, density: 1.25, path: (x) => walkY + Math.sin(x / 260) * 8, orb: { x: 0.7, y: 0.17 }, clearings: [{ x: width / 2, w: width + 200 }],
    paint: (c, P) => {
      paintStump(c, P, 470, B + 6, 0.62, 3); c.globalAlpha = 1;
      for (let i = 0; i < n; i++) { bury(c, P, bx(i), B + 4, 200); const b = paintBush(i % 2 ? 'grass' : 'sapling', P, i + 3, 62 + (i * 29) % 40); c.drawImage(b.img, bx(i) + GAP / 2 - b.cx, B + 8 - b.base); bury(c, P, bx(i) + GAP / 2, B + 8, 70); }
      for (let x = 40, i = 0; x < width; x += 250 + (i * 71) % 90, i++) { const b = paintBush((['grass', 'bush'] as const)[i % 2], P, i + 5, 100), y = H * 0.93 + (i % 3) * 14; c.drawImage(b.img, x - b.cx, y - b.base); bury(c, P, x, y, 100); }
    },
  });
  const P = F.P, cam = s.cameras.main; cam.setBounds(0, 0, width, H); cam.scrollX = 0;
  const mound = bake(s, 'mound', 300, 70, (c) => bury(c, P, 150, 26, 240));

  // ── trees
  const cands: Cand[] = R.grove.map((t, i) => {
    const p = paintSpec(t, P, { px: t.hm * PXM, heavy: true, trunk: 0.09 * PXM + 8 }), x = bx(i), box = s.add.container(x, B).setDepth(10 + i).setBlendMode(Phaser.BlendModes.NORMAL), put = (key: string, y: number) => s.add.image(-p.cx, y - p.base, key).setOrigin(0);
    s.add.image(x - 90, B + 26, 'glow').setTint(P.snowDeep).setDisplaySize(p.w * 3.4, 120).setAngle(-9).setAlpha(0.8).setDepth(9);
    box.add(put(addTex(s, `bare${i}`, p.bare), 0));
    const heart = { x: p.heart.x - p.cx, y: p.heart.y - p.base };
    let eyes: Img | undefined;
    if (t.guest === 'nest') { eyes = s.add.image(heart.x, heart.y, nestTex(s)).setScale(0.62).setAlpha(0).setTint(P.sprite); box.add(eyes); }
    else if (t.guest) { eyes = s.add.image(heart.x, heart.y, eyesTex(s)).setScale(0.5).setAlpha(0); box.add(eyes); }
    if (t.guest === 'squirrel') for (let j = 0; j < 5; j++) s.add.image(x + (j - 2) * 21 + (j % 2) * 8, B + 30 + (j * 13) % 17, coneTex(s)).setScale(0.26).setAngle(70 + j * 41).setDepth(30).setTint(P.sprite);
    const bands = p.bands.map((b, j) => put(addTex(s, `snow${i}.${j}`, b.img), b.y)); box.add([bands[2], bands[1], bands[0]]);
    s.add.image(x, B + 2, mound).setDepth(28);
    return { t, x, box, bands, w: Math.max(70, p.w), h: p.h, heart, eyes, known: false, a: 0, va: 0, want: 0, left: 3 };
  });

  // ── people
  const kid = createKid(s, 330, walkY, { scale: 0.56 }).setDepth(100), lamp = lightKid(s, P, kid, { lantern: true });
  const fo = createForester(s, P, 176, walkY - 6, 0.62).setDepth(99);
  const bird = s.add.image(0, 0, birdTex(s)).setScale(0.4).setDepth(120).setTint(P.sprite).setVisible(false);
  const say = (k: string, v?: Record<string, string | number>, ms = 0) => s.talk.say(s.tr(k, v), fo.x - cam.scrollX, fo.y - 330, ms);

  // ── the pole: red and white, a mark every half metre, and the wish as a warm band
  const PH = 3.15 * PXM, pole = s.add.container(0, B + 22).setDepth(92).setVisible(false).setBlendMode(Phaser.BlendModes.NORMAL);
  pole.add(s.add.image(0, 6, bake(s, 'pole', 34, PH + 16, (c) => { for (let i = 0; i < 6.3; i++) { const y = PH + 6 - (i + 1) * PXM / 2; c.fillStyle = i % 2 ? '#f6efe2' : '#cc433d'; c.fillRect(11, Math.max(4, y), 13, PXM / 2 + 1); } const g = c.createLinearGradient(11, 0, 24, 0); g.addColorStop(0, 'rgba(40,36,90,0.5)'); g.addColorStop(0.6, 'rgba(40,36,90,0)'); c.fillStyle = g; c.fillRect(11, 4, 13, PH + 4); c.fillStyle = rgba(P.snowLit); blob(c, 18, 5, 10, 6); }, 1.5)).setOrigin(0.5, 1).setScale(1 / 1.5));
  for (let m = 1; m <= 3; m++) pole.add(s.add.text(14, -m * PXM - 14, `${m} м`.replace('м', s.tr('m')), { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: '#fff4e2', stroke: '#1d2333', strokeThickness: 5 }).setOrigin(0, 0.5));
  const band = s.add.graphics().setDepth(91).setAlpha(0), bandTxt = s.add.text(0, 0, '', { fontFamily: FONT_UI, fontSize: '23px', fontStyle: 'bold', color: '#ffd98c', stroke: '#1d2333', strokeThickness: 6 }).setOrigin(0.5, 1).setDepth(92).setAlpha(0);
  const num = (v: number) => v.toFixed(1).replace('.', s.tr('dot'));
  const plant = (c: Cand) => {
    const px = c.x + Math.min(c.w * 0.92 + 26, 190), l = c.x - Math.min(c.w * 0.5, 80) - 30, y1 = B - R.wish.hi * PXM, y0 = B - R.wish.lo * PXM;
    pole.setPosition(px, B + PH).setVisible(true); s.tweens.killTweensOf([pole, band, bandTxt]); s.tweens.add({ targets: pole, y: B + 22, duration: 330, ease: 'Back.easeOut', onComplete: () => { s.snd('ft.thunk', 0.4, 0.8); s.fx.puff(px, B + 20, P.snowLit, 7); } });
    band.clear().setAlpha(0).fillStyle(0xffc25c, 0.2).fillRect(l, y1, px - l, y0 - y1); for (const y of [y0, y1]) { band.lineStyle(4, 0xffc25c, 0.95); for (let x = l; x < px; x += 20) band.lineBetween(x, y, Math.min(px, x + 12), y); }
    bandTxt.setText(`${num(R.wish.lo)}–${num(R.wish.hi)} ${s.tr('m')}`).setPosition(l + 30, y1 - 6).setAlpha(0); s.tweens.add({ targets: [band, bandTxt], alpha: 1, delay: 300, duration: 250 });
  };

  // ── bottom: the permit and the button
  const by = s.ui.bottom - 62; let cur = -1, busy = true, tag: Phaser.GameObjects.Container | undefined, nudged = false;
  const W1 = 408, permit = s.add.container(s.ui.left + W1 / 2, by).setDepth(2050).setScrollFactor(0).setBlendMode(Phaser.BlendModes.NORMAL).setVisible(false);
  const paper = (w: number, h: number) => { const g = s.add.graphics(); g.fillStyle(0x10162c, 0.35).fillRoundedRect(-w / 2 + 4, -h / 2 + 7, w, h, 12).fillStyle(0xf6e8c9, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12).lineStyle(2, 0xc9a874, 0.8).strokeRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 7); return g; };
  permit.add([paper(W1, 116), s.add.text(0, -3, `${num(R.wish.lo)}–${num(R.wish.hi)} ${s.tr('m')}\n${s.tr('shape.' + R.wish.shape)}\n${s.tr('top.' + R.wish.top)}`, { fontFamily: FONT_UI, fontSize: '26px', fontStyle: 'bold', color: '#46304a', align: 'center', lineSpacing: -5 }).setOrigin(0.5)]);
  permit.setSize(W1, 116).setInteractive().on('pointerup', () => { if (!busy) card(false); });
  const cut = glassButton(s, P, W - s.ui.left - 112, by, s.tr('cut'), () => choose()).setScrollFactor(0).setVisible(false).setDepth(2050);

  const card = (first: boolean) => {
    busy = true; const h = 560, c = s.add.container(W / 2, H * 0.5 + 60).setDepth(2200).setScrollFactor(0).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL), tx = (y: number, t: string, size: number, col = '#46304a', f = FONT_UI) => s.add.text(0, y, t, { fontFamily: f, fontSize: `${size}px`, fontStyle: f === FONT_UI ? 'bold' : 'normal', color: col, align: 'center', wordWrap: { width: 490 }, lineSpacing: 2 }).setOrigin(0.5);
    const shade = s.add.rectangle(W / 2, H / 2, W, H, P.ink, 0.35).setDepth(2190).setScrollFactor(0).setInteractive(), seal = s.add.graphics({ x: 214, y: 208 }).setAngle(-14).setScale(0.74); seal.lineStyle(5, 0x3d5fa8, 0.6).strokeCircle(0, 0, 58).lineStyle(2, 0x3d5fa8, 0.6).strokeCircle(0, 0, 47).fillStyle(0x3d5fa8, 0.6).fillTriangle(0, -32, -24, 6, 24, 6).fillTriangle(0, -10, -30, 26, 30, 26);
    c.add([paper(560, h), tx(-226, s.tr('permit'), 34, '#8a3b34'), tx(-118, s.tr('wish.' + R.wish.id), 42, '#46304a', FONT_TITLE), tx(24, `${num(R.wish.lo)}–${num(R.wish.hi)} ${s.tr('m')}\n${s.tr('shape.' + R.wish.shape)}\n${s.tr('top.' + R.wish.top)}`, 34), tx(134, s.tr('nobody'), 26, '#7a5a4a'), seal]);
    const b = glassButton(s, P, W / 2, H * 0.5 + 60 + 214, s.tr(first ? 'go' : 'back'), () => shut()).setScrollFactor(0).setDepth(2210);
    s.tweens.add({ targets: c, alpha: 1, y: H * 0.5 + 40, duration: 320, ease: 'Back.easeOut' }); s.snd('paper', 0.6);
    let done = false; const shut = () => { if (done) return; done = true; s.snd('paper', 0.4, 1.2); shade.destroy(); b.destroy(); s.tweens.add({ targets: c, scale: 0.4, x: permit.x, y: permit.y, alpha: 0, duration: 280, onComplete: () => { c.destroy(); permit.setVisible(true); } }); busy = false; if (first) { s.hint('h.walk'); say('hello'); cam.pan(0, 0, 1); } };
    shade.on('pointerup', shut);
  };

  const waddle = (o: Phaser.GameObjects.Container, x: number, ms: number, done?: () => void) => { s.tweens.killTweensOf(o); s.tweens.add({ targets: o, x, duration: ms, ease: 'Sine.easeInOut', onUpdate: () => { o.angle = Math.sin(s.time.now / 95) * 3; }, onComplete: () => { o.angle = 0; done?.(); } }); };
  const visit = (i: number) => {
    if (busy || i === cur) return; const c = cands[i]; cur = i; s.hint(''); tag?.destroy(); tag = undefined; cut.setVisible(false); s.tweens.add({ targets: [band, bandTxt], alpha: 0, duration: 120 }); pole.setVisible(false);
    const tx = c.x - 128, d = Math.abs(tx - kid.x), ms = Phaser.Math.Clamp(d * 1.9, 300, 1300); s.talk.hush();
    kid.walkTo(tx, () => { if (cur !== i) return; arrive(c); }, d / (ms / 1000)); waddle(fo, c.x - 252, ms + 120); s.tweens.killTweensOf(cam); s.tweens.add({ targets: cam, scrollX: Phaser.Math.Clamp(c.x - W / 2 - 24, 0, width - W), duration: ms + 80, ease: 'Sine.easeInOut' });
    for (let k = 0; k < ms / 210; k++) s.time.delayedCall(k * 210, () => s.snd('snowstep', 0.3, 0.9 + (k % 2) * 0.2));
  };
  const arrive = (c: Cand) => {
    plant(c); tag = glassLabel(s, P, c.x, B + 34, s.tr('name.' + c.t.who), { size: 28, accent: P.warm }).setDepth(140).setScale(0.6); s.tweens.add({ targets: tag, scale: 1, duration: 260, ease: 'Back.easeOut' }); cut.setVisible(true);
    say('line.' + c.t.who); fo.nod(); if (c.left) s.hint('h.shake');
    if (c.t.guest && !c.known && fo.bird.visible) s.time.delayedCall(900, () => { if (cands[cur] !== c || c.known) return; fo.bird.setVisible(false); bird.setVisible(true).setPosition(fo.x - 8, fo.y - 280); s.snd('ft.tweet', 0.8); s.tweens.add({ targets: bird, x: c.x + c.heart.x + 40, duration: 700, ease: 'Sine.easeInOut' }); s.tweens.add({ targets: bird, y: B + c.heart.y - 60, duration: 700, ease: 'Back.easeOut', hold: 1900, onComplete: () => { bird.setVisible(false); fo.bird.setVisible(true); } }); });
  };

  // ── shaking
  const shed = (c: Cand) => {
    if (!c.left) return; const j = 3 - c.left; c.left--; const b = c.bands[j], y = B - c.h + (c.h * (j + 0.45)) / 3, w = c.w * (0.5 + j * 0.45);
    s.tweens.add({ targets: b, y: b.y + 90, alpha: 0, duration: 330, ease: 'Quad.easeIn', onComplete: () => b.setVisible(false) }); shedSnow(s, P, c.x, y, B + 14, w * 1.5); s.snd('crunch', 0.5, 0.7 + j * 0.15); buzz(18);
    if (!c.left) { s.hint(''); s.snd('whoosh', 0.3, 0.8);
      if (R.r() < 0.45) s.time.delayedCall(380, () => { fo.snow.setVisible(true).setScale(1 / 1.2).setAlpha(1); fo.brows(1); s.snd('splat', 0.5); say('snowed'); s.time.delayedCall(1500, () => { s.tweens.add({ targets: fo.rig, angle: { from: -5, to: 5 }, duration: 60, yoyo: true, repeat: 4, onComplete: () => { fo.rig.angle = 0; } }); s.fx.puff(fo.x, fo.y - 270, P.snowLit, 16); fo.snow.setVisible(false); }); });
      else { const m = judge(c.t, R.wish); s.time.delayedCall(420, () => { if (!s.talk.last || cands[cur] !== c) return; if (!m.top) say('see.top.' + c.t.top); else if (!m.shape && c.t.gap) say('see.gap'); else if (m.n === 3 && !c.t.guest) fo.brows(1); }); }
      if (c.eyes && c.t.guest === 'nest') s.tweens.add({ targets: c.eyes, alpha: 1, duration: 300 });
    }
  };
  const peek = (c: Cand) => {
    c.known = true; if (c.eyes && c.t.guest !== 'nest') c.eyes.setVisible(false); busy = true; const hx = c.x + c.heart.x, hy = B + c.heart.y;
    const over = (k: string) => { say(k); fo.nod(); s.time.delayedCall(900, () => { busy = false; tag?.destroy(); tag = glassLabel(s, P, c.x, B + 34, s.tr('taken'), { size: 26, accent: 0xff8a6a }).setDepth(140); }); };
    if (c.t.guest === 'squirrel') {
      const q = s.add.image(hx, hy, squirrelTex(s)).setScale(0.2).setDepth(110).setTint(P.sprite).setFlipX(true); s.snd('ft.chatter', 1); s.tweens.add({ targets: q, scale: 0.6, y: hy - 24, duration: 260, ease: 'Back.easeOut' }); s.tweens.add({ targets: q, angle: { from: -6, to: 6 }, duration: 70, yoyo: true, repeat: 7, delay: 260 });
      const co = s.add.image(hx - 20, hy, coneTex(s)).setScale(0.5).setDepth(112).setVisible(false); s.time.delayedCall(620, () => { co.setVisible(true); s.snd('whoosh', 0.4, 1.4); s.tweens.add({ targets: co, angle: -500, duration: 420 }); s.fx.arcTo(co, fo.x, fo.y - 262, 120, 420, () => { s.snd('ft.thunk', 0.6, 1.5); buzz(20); fo.nod(); fo.brows(1); s.tweens.add({ targets: co, y: walkY, x: fo.x + 50, angle: -700, duration: 420, ease: 'Bounce.easeOut' }); over('guest.squirrel'); }); });
    } else if (c.t.guest === 'owl') { const o = addOwl(s, P, hx, hy + 40, 0.2, 110); s.tweens.add({ targets: o, scale: 0.85, duration: 300, ease: 'Back.easeOut' }); s.snd('hoot', 0.8); s.time.delayedCall(500, () => over('guest.owl')); }
    else { s.fx.sparkle(hx, hy, P.warm, 6); s.snd('ft.tweet', 0.7); over('guest.nest'); }
  };
  const choose = () => {
    const c = cands[cur]; if (!c || busy) return;
    if (c.left && !nudged) { nudged = true; say('shakefirst'); s.hint('h.shake'); return; }
    if (c.known) { say('livehere'); fo.brows(1); return; }
    busy = true; s.hint(''); cut.setVisible(false); fo.doff(); say('sorry', { name: s.tr('name.' + c.t.who) }, 1700);
    s.time.delayedCall(1500, () => {
      if (c.t.guest) { R.oops++; s.snd('wrong', 0.5); cut.setVisible(true); peek(c); return; }
      R.tree = c.t; R.match = judge(c.t, R.wish); s.go('saw');
    });
  };

  // ── touch
  let down: { x: number; y: number; sx: number; tree: boolean; moved: number; dir: number; run: number; px: number } | null = null;
  s.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
    if (busy || over.length) return; const c = cands[cur], wx = p.x + cam.scrollX;
    down = { x: p.x, y: p.y, sx: cam.scrollX, tree: !!c && Math.abs(wx - c.x) < c.w + 60 && p.y > B - c.h - 40 && p.y < B + 30, moved: 0, dir: 0, run: 0, px: p.x };
  });
  s.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    const d = down; if (!d || !p.isDown) return; const dx = p.x - d.px; d.px = p.x; d.moved += Math.abs(dx);
    if (d.tree) {
      const c = cands[cur]; c.want = Phaser.Math.Clamp((p.x - d.x) * 0.06, -8, 8); if (!dx) return; const q = Math.sign(dx); if (q !== d.dir) { d.dir = q; d.run = 0; } const was = d.run; d.run += Math.abs(dx);
      if (was < 62 && d.run >= 62) { shed(c); if (!c.left) shedSome(c); }
    } else if (d.moved > 14) { s.tweens.killTweensOf(cam); cam.scrollX = Phaser.Math.Clamp(d.sx - (p.x - d.x), 0, width - W); }
  });
  const shedSome = (c: Cand) => { s.snd('snowstep', 0.3, 1.2); if (c.eyes && c.t.guest !== 'nest') c.eyes.setAlpha(1); };
  s.input.on('pointerup', (p: Phaser.Input.Pointer) => {
    const d = down; down = null; const c0 = cands[cur]; if (c0) c0.want = 0; if (!d || busy || d.moved > 16) return; const wx = p.x + cam.scrollX;
    if (d.tree) { if (c0.t.guest && c0.left < 3 && !c0.known && Math.hypot(wx - c0.x - c0.heart.x, p.y - B - c0.heart.y) < 85) peek(c0); else { c0.va += (wx < c0.x ? 1 : -1) * 60; shed(c0); } return; }
    let b = -1, bd = 235; cands.forEach((c, i) => { const q = Math.abs(c.x - wx); if (q < bd) { bd = q; b = i; } }); if (b >= 0) visit(b);
  });
  let blink = 0;
  s.tick((dt) => {
    lamp.sync(); blink += dt; const on = blink % 2.4 < 0.95;
    for (const c of cands) { c.va += ((c.want - c.a) * 190 - c.va * 7) * dt; c.a += c.va * dt; c.box.angle = c.a * 0.55; if (c.eyes && c.t.guest !== 'nest' && !c.known) { const v = on && c.left < 3 ? 1 : 0; c.eyes.alpha += (v - c.eyes.alpha) * Math.min(1, dt * 14); } }
  });

  applyCinematicLook(s, { phase: P.phase, grain: 0.1, vignette: 1.15 });
  void mix; void T;
  s.time.delayedCall(s.fast ? 0 : 350, () => card(true));
  s.expose({
    stage: 'glade', H, wish: R.wish, right: cands.findIndex((c) => judge(c.t, R.wish).n === 3 && !c.t.guest), get busy() { return busy; }, get cur() { return cur; }, get said() { return s.talk.last; }, cut: { x: cut.x, y: cut.y }, goBtn: { x: W / 2, y: H * 0.5 + 274 },
    get trees() { return cands.map((c, i) => ({ i, x: c.x - cam.scrollX, y: B - c.h * 0.45, w: c.w, guest: c.t.guest, m: judge(c.t, R.wish), left: c.left, known: c.known, heart: { x: c.x + c.heart.x - cam.scrollX, y: B + c.heart.y } })); }, show: (i: number) => visit(i),
  });
}
