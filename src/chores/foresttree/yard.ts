import Phaser from 'phaser';
import { applyCinematicLook } from '../../core/look';
import { FONT_TITLE, FONT_UI, H, W } from '../../core/style';
import { LANTERN, addForest, addGlow, addHare, addSmoke, bury, glassButton, glassLabel, glassPanel, hutLights, lightKid, mix, paintHut, paintLanternPost, paintStump, warmLight } from '../../forest';
import { createKid } from '../../kid';
import { addTex, bake, birdTex, buzz, createForester, kidArms } from './art';
import { PXM } from './glade';
import { FINDS, type AlbumTree } from './Scene';
import type ForestTreeScene from './Scene';
import { note } from './sfx';
import { NAMES, paintSpec } from './trees';

const LAMPS = [0xffd257, 0xff7a5c, 0x7fd8ff, 0xffa63d, 0x9fe08a];

/** STAGE 4 — the forester's yard: raise the tree, off with the rope, the verdict, light the lanterns (they play the tune), Frosya is the star, the album. */
export function buildYard(s: ForestTreeScene): void {
  const R = s.run, B = Math.round(H * 0.72), TX = 400, hutX = 150, hutY = B - 66;
  const F = addForest(s, {
    id: 'foresttree', seed: 33, ground: B - 70, density: 1.1, orb: { x: 0.76, y: 0.16 }, clearings: [{ x: 330, w: 620 }],
    lights: [...hutLights(hutX, hutY, 1.2), { x: 650 + LANTERN.x * 1.15, y: B - 30 + LANTERN.y * 1.15, r: 250 }],
    paint: (c, P) => { paintHut(c, P, hutX, hutY, 1.2); paintLanternPost(c, P, 650, B - 30, 1.15); paintStump(c, P, 86, B + 150, 0.8, 5); bury(c, P, 650, B - 28, 90); },
  }), P = F.P;
  addSmoke(s, P, hutX + 62, hutY - 262, 1.1);

  // ── the tree, tied
  const PX = PXM * Math.min(1.35, (B - s.ui.top - 270) / (3.05 * PXM)), spec = R.tree, tp = paintSpec(spec, P, { px: spec.hm * PX, trunk: 0.09 * PX + 6, dust: 0.35, lost: (1 - R.cond) * 0.9 }), TH = tp.h;
  { const c = tp.bare.getContext('2d')!; warmLight(c, { x: tp.cx - tp.w * 0.95, y: tp.base - 60, r: tp.w * 1.5, power: P.warmth * 0.4 }); warmLight(c, { x: tp.cx + tp.w * 1.05, y: tp.base - 150, r: tp.w * 1.15, power: P.warmth * 0.32 }); }
  const tree = s.add.container(TX, B).setDepth(20).setBlendMode(Phaser.BlendModes.NORMAL), body = s.add.image(0, 0, addTex(s, 'yardtree', tp.bare)).setOrigin(tp.cx / tp.bare.width, tp.base / tp.bare.height), ropes = s.add.graphics();
  const warm = addGlow(s, TX, B - TH * 0.45, TH * 0.62, 0xffb35a, 0.4, 19).setAlpha(0); s.tweens.killTweensOf(warm);
  tree.add([body, ropes]); body.setScale(0.36, 1); tree.setAngle(-76);
  for (let i = 0; i < 7; i++) { const u = 0.14 + i * 0.11, hw = tp.w * (1 - u) * 0.44 + 9; ropes.lineStyle(7, 0xe2c08a, 1).beginPath(); for (let j = -5; j <= 5; j++) { const x = (j / 5) * hw, y = -TH * u + Math.cos((j / 5) * 1.5) * 9; if (j === -5) ropes.moveTo(x, y); else ropes.lineTo(x, y); } ropes.strokePath(); }
  s.add.image(TX, B + 2, bake(s, 'yardmound', 320, 80, (c) => bury(c, P, 160, 28, 250))).setDepth(28);

  // ── people
  const kid = createKid(s, 196, B + 96, { scale: 0.6 }).setDepth(100), fo = createForester(s, P, 594, B + 84, 0.62).setDepth(99); lightKid(s, P, kid);
  if (R.hare) addHare(s, P, 318, B + 120, 0.95, 101).disableInteractive();
  const say = (k: string, ms = 0) => { s.talk.say(s.tr(k), fo.x - 20, fo.y - 320, ms); }, later = (ms: number, fn: () => void) => s.time.delayedCall(s.fast ? ms * 0.45 : ms, fn), kidHop = () => { kidArms(kid, 150, -150); s.tweens.add({ targets: kid, y: B + 66, duration: 170, yoyo: true, ease: 'Sine.easeOut', onComplete: () => kidArms(kid, 0, 0) }); };
  applyCinematicLook(s, { phase: P.phase, grain: 0.1, vignette: 1.12 });

  // ── quality of the whole run
  const g01 = Phaser.Math.Clamp, fall = { drift: 1, lunch: 0.8, snowman: 0.7, stump: 0.6, young: 0.45 }[R.hit], rhythm = R.strokes ? R.good / R.strokes : 0.8;
  R.quality = g01(0.35 * (R.match.n / 3) - 0.02 * Math.min(2, R.oops) + 0.2 * rhythm + 0.1 * fall + 0.25 * g01((R.cond - 0.5) / 0.45, 0, 1) + 0.1 * g01(R.pie * 1.35, 0, 1), 0.05, 1);

  // ── 1. raise it: pull up, it creaks, it wants back
  let ph: 'raise' | 'open' | 'verdict' | 'lights' | 'party' | 'album' = 'raise', k = 0, last: { x: number; y: number } | null = null, creak = 0, lit = 0;
  s.hint('h.raise'); later(400, () => { if (ph === 'raise') say('heave'); });
  const arrow = s.add.text(TX - 10, B - 150, '⇧', { fontFamily: FONT_UI, fontSize: '90px', fontStyle: 'bold', color: '#ffe2a0' }).setOrigin(0.5).setDepth(60).setAlpha(0.9); s.tweens.add({ targets: arrow, y: B - 230, alpha: 0.2, duration: 800, repeat: -1 });
  const raise = (d: number) => { if (ph !== 'raise') return; k = g01(k + d, 0, 1); arrow.setVisible(k < 0.08); if (k > creak + 0.14) { creak = k; s.snd('ft.creak', 0.35, 1.3 + k * 0.5); buzz(10); fo.pose(120 * k, -120 * k, 160); kidArms(kid, 110 * k, -110 * k); } if (k >= 1) stand(); };
  const stand = () => {
    ph = 'open'; s.hint(''); arrow.destroy(); s.tweens.add({ targets: tree, angle: 0, duration: 420, ease: 'Back.easeOut' });
    s.snd('ft.thunk', 0.9, 0.7); s.snd('ft.boom', 0.35, 1.5); buzz([40, 30, 20]); for (const x of [-70, 0, 70]) s.fx.puff(TX + x, B, P.snowLit, 8); fo.pose(8, -8); kidArms(kid, 0, 0);
    later(620, () => say('open')); later(1500, () => {
      ropes.destroy(); s.snd('ft.snap', 0.7, 1.5); s.snd('whoosh', 0.8, 0.9); buzz(35); s.tweens.add({ targets: body, scaleX: 1, duration: 1100, ease: 'Elastic.easeOut', easeParams: [1.1, 0.42] });
      for (let i = 0; i < 9; i++) s.fx.puff(TX + (i % 2 ? 1 : -1) * tp.w * (0.2 + (i % 4) * 0.2), B - TH * (0.15 + i * 0.08), P.snowLit, 3); kidHop(); later(900, verdict);
    });
  };

  // ── 2. three things were asked for
  const chips: Phaser.GameObjects.Container[] = [], num = spec.hm.toFixed(1).replace('.', s.tr('dot'));
  const verdict = () => {
    ph = 'verdict'; const M = R.match, w = R.wish, list: [string, boolean][] = [[`${num} ${s.tr('m')}`, M.h], [s.tr(`c.shape.${w.shape}`), M.shape], [s.tr('c.top'), M.top]], y = s.ui.top + 218;
    list.forEach(([t, ok]) => { const c = glassLabel(s, P, 0, y, `${ok ? '✓' : '✗'}  ${t}`, { size: 30, accent: ok ? 0x9fe08a : 0xff9a7c }); (c.list[1] as Phaser.GameObjects.Text).setColor(ok ? '#c8f5b4' : '#ffc4ac'); c.setDepth(2010).setScale(0); chips.push(c); });
    const tot = chips.reduce((a, c) => a + (c as unknown as { w: number }).w + 14, -14); let x = W / 2 - tot / 2; for (const c of chips) { const cw = (c as unknown as { w: number }).w; c.setX(x + cw / 2); x += cw + 14; }
    chips.forEach((c, i) => later(i * 420, () => { s.tweens.add({ targets: c, scale: 1, duration: 260, ease: 'Back.easeOut' }); s.snd(list[i][1] ? 'ding' : 'ft.boing', 0.6, list[i][1] ? 1 + i * 0.2 : 0.8); buzz(12); if (list[i][1]) fo.nod(); else fo.brows(1); }));
    const word = M.n === 3 ? (w.id === 'lonely' ? 'v.lonely' : 'v.good') : M.n <= 1 ? 'v.none' : !M.h ? (spec.hm > w.hi ? 'v.tall' : 'v.short') : !M.shape ? `v.shape.${w.shape}` : 'v.top';
    later(1300, () => { say(word, 2500); if (M.n === 3) fo.hop(); }); later(3900, () => { say(R.cond >= 0.93 ? 'k.full' : R.cond >= 0.72 ? 'k.some' : 'k.bare', 2300); }); later(4300, lights);
  };

  // ── 3. lanterns: a finger along the tree plays the tune
  const N = s.fast ? 6 : 14, lampKey = bake(s, 'lamp', 34, 46, (c) => { c.fillStyle = '#e8c98a'; c.fillRect(12, 2, 10, 7); const g = c.createRadialGradient(20, 22, 2, 17, 26, 17); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#e6e6e6'); g.addColorStop(1, '#8c8c96'); c.fillStyle = g; c.beginPath(); c.ellipse(17, 26, 13, 17, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(40,30,50,0.35)'; c.fillRect(6, 20, 22, 1.5); c.fillRect(6, 31, 22, 1.5); }, 1.5);
  const lamps = Array.from({ length: N }, (_, i) => { const u = 0.12 + (i / (N - 1)) * 0.7, side = Math.sin(i * 1.75 + 0.6), x = TX + side * tp.w * (1 - u) * 0.62, y = B - TH * u; const col = LAMPS[i % LAMPS.length]; return { x, y, col, on: false, glow: s.add.image(x, y, 'glow').setTint(col).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(120, 120).setDepth(41).setAlpha(0), im: s.add.image(x, y, lampKey).setScale(0).setTint(mix(col, P.ink, 0.55)).setDepth(40) }; });
  const lights = () => { if (ph !== 'verdict') return; ph = 'lights'; s.hint('h.lights'); lamps.forEach((l, i) => s.tweens.add({ targets: l.im, scale: 0.72, delay: i * 45, duration: 260, ease: 'Back.easeOut' })); chips.forEach((c) => s.tweens.add({ targets: c, alpha: 0, delay: 2600, duration: 400 })); };
  const light = (l: (typeof lamps)[number]) => {
    if (l.on) return; l.on = true; l.im.setTint(mix(l.col, 0xffffff, 0.35)); s.tweens.add({ targets: l.im, scale: { from: 1.15, to: 0.8 }, duration: 420, ease: 'Elastic.easeOut' }); s.tweens.add({ targets: l.glow, alpha: { from: 1, to: 0.42 }, duration: 500 });
    s.snd('ft.sing', 1, note(lit)); s.fx.sparkle(l.x, l.y, l.col, 5); buzz(12); lit++; warm.setAlpha(0.42 * (lit / N)); if (lit % 4 === 2) fo.nod(); if (lit === N) party();
  };
  const touch = (x: number, y: number, r: number) => { if (ph === 'lights') for (const l of lamps) if (Phaser.Math.Distance.Between(x, y, l.x, l.y) < r) light(l); };
  s.input.on('pointerdown', (p: Phaser.Input.Pointer) => { last = { x: p.x, y: p.y }; if (ph === 'raise') { raise(0.04); return; } if (ph === 'lights') { const near = lamps.filter((l) => !l.on).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; if (near && Math.hypot(near.x - p.x, near.y - p.y) < 130) light(near); } });
  s.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!p.isDown || !last) return; if (ph === 'raise') raise(Math.max(0, last.y - p.y) / 620); else { const d = Math.hypot(p.x - last.x, p.y - last.y), n = Math.max(1, Math.ceil(d / 40)); for (let i = 1; i <= n; i++) touch(last.x + ((p.x - last.x) * i) / n, last.y + ((p.y - last.y) * i) / n, 58); } last = { x: p.x, y: p.y }; });
  s.input.on('pointerup', () => { last = null; });

  // ── 4. the tune finishes by itself, Frosya takes her place
  const party = () => {
    ph = 'party'; s.hint(''); const steps = s.fast ? 4 : 14, tops = tp.tops.map((q) => ({ x: TX + q.x - tp.cx, y: B + q.y - tp.base }));
    for (let i = 0; i < steps; i++) later(420 + i * 250, () => { s.snd('ft.sing', 0.85, note(N + i)); lamps.forEach((l, j) => { if ((j + i) % 3 === 0) s.tweens.add({ targets: l.glow, alpha: { from: 1, to: 0.42 }, duration: 380 }); }); if (i % 4 === 0) fo.hop(); if (i % 4 === 2) kidHop(); fo.pose(i % 2 ? 130 : 30, i % 2 ? -30 : -130, 200); });
    const end = 420 + steps * 250; later(end - 500, () => fo.pose(8, -8));
    later(700, () => {
      fo.bird.setVisible(false); tops.forEach((q, i) => { const b = s.add.image(fo.x - 8, fo.y - 280, birdTex(s)).setScale(0.45).setOrigin(0.5, 0.95).setDepth(46).setTint(mix(P.sprite, 0xffffff, 0.5)); s.snd('ft.tweet', 0.7, 1 + i * 0.2); s.fx.arcTo(b, q.x, q.y + 4, 140, 900 + i * 300, () => {
        s.snd('ding', 0.8, 1.3 + i * 0.2); buzz(25); s.fx.sparkle(q.x, q.y - 20, 0xffe2a0, 16); const halo = s.add.image(q.x, q.y - 20, 'glow').setTint(0xffd98a).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(230, 230).setDepth(45).setAlpha(0); s.tweens.add({ targets: halo, alpha: 0.9, duration: 500 }); s.tweens.add({ targets: halo, scale: halo.scale * 1.15, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }); });
    });
    later(end + 100, () => say('star', 2400));
    if (R.quality >= 0.86 || s.rare) later(end + 300, () => { const st = s.add.image(W * 0.95, s.ui.top + 110, 'glow').setTint(0xfff2cc).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(180, 14).setAngle(-24).setDepth(15); s.snd('ft.sing', 0.5, 3); s.tweens.add({ targets: st, x: 30, y: st.y + 330, duration: 900, ease: 'Sine.easeIn', onComplete: () => st.destroy() }); });
    const extra = R.quality >= 0.86 || s.rare ? 'wishstar' : R.hare ? 'p.hare' : R.coneMax > 0 && R.cones >= R.coneMax * 0.85 ? 'p.cones' : 'plant';
    later(end + 2700, () => say(R.pie >= 0.55 ? 'p.hot' : R.pie >= 0.3 ? 'p.warm' : 'p.cold', 2300)); later(end + 5200, () => say(extra, 3200));
    later(end + 700, () => { const b = glassButton(s, P, W / 2, s.ui.bottom - 62, s.tr('toalbum'), () => { if (ph !== 'party') return; b.destroy(); album(); }); b.setScale(0); s.tweens.add({ targets: b, scale: 1, duration: 300, ease: 'Back.easeOut' }); });
  };

  // ── 5. the album: sixteen characters, the records
  let doneAt = { x: W / 2, y: 0 };
  const album = () => {
    ph = 'album'; s.talk.hush(); s.snd('ft.slide', 0.5, 1.4); const A = s.album(), stars = R.quality >= 0.8 ? 3 : R.quality >= 0.58 ? 2 : 1, isNew = !A.seen[spec.who];
    const mine: AlbumTree = { ...spec, lost: Math.round((1 - R.cond) * 100) / 100, stars, wish: R.wish.id, ok: R.match.n };
    A.trees = [mine, ...A.trees.filter((t) => t.who !== spec.who)].slice(0, NAMES); A.seen[spec.who] = (A.seen[spec.who] ?? 0) + 1; if (R.find) A.finds[R.find] = (A.finds[R.find] ?? 0) + 1;
    const rec: Record<string, boolean> = {}, up = (key: 'tall' | 'combo' | 'whole' | 'cones', v: number) => { if (v > (A.best[key] ?? 0)) { rec[key] = A.best[key] !== undefined; A.best[key] = v; } }; up('tall', spec.hm); up('combo', R.combo); up('whole', Math.round(R.cond * 100)); up('cones', R.cones);
    s.add.rectangle(W / 2, H / 2, W, H, P.ink, 0.55).setDepth(2199).setInteractive();
    const y0 = s.ui.top + 58, y1 = s.ui.bottom - 128, ph0 = y1 - y0, recH = 5 * 37 + 22, cw = 160, ch = (ph0 - 84 - recH) / 4, box = s.add.container(0, 0).setDepth(2200).setBlendMode(Phaser.BlendModes.NORMAL), put = <T extends Phaser.GameObjects.GameObject>(o: T): T => { box.add(o); return o; };
    put(glassPanel(s, P, W / 2, (y0 + y1) / 2, W - 32, ph0)); put(s.add.text(W / 2, y0 + 44, `${s.tr('album')}  ${Object.keys(A.seen).length}/${NAMES}`, { fontFamily: FONT_TITLE, fontSize: '46px', color: '#ffe2a0' }).setOrigin(0.5));
    const px = ch - 46, blank = paintSpec({ who: 0, hm: 2, spread: 0.25, top: 'straight', gap: 0, bow: 0, guest: '', seed: 3 }, P, { px: px * 0.8, dust: 0 }), bk = addTex(s, 'albblank', blank.bare);
    for (let i = 0; i < NAMES; i++) {
      const x = W / 2 + ((i % 4) - 1.5) * cw, y = y0 + 84 + Math.floor(i / 4) * ch + ch - 34, t = A.trees.find((q) => q.who === i), me = i === spec.who;
      if (me) put(s.add.graphics().fillStyle(0xffc25c, 0.2).fillRoundedRect(x - cw / 2 + 4, y - ch + 38, cw - 8, ch - 6, 20));
      if (!t) { put(s.add.image(x, y - 4, bk).setOrigin(blank.cx / blank.bare.width, blank.base / blank.bare.height).setTint(P.ink).setAlpha(0.55)); put(s.add.text(x, y + 14, '?', { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: '#9fb2d8' }).setOrigin(0.5)); continue; }
      const p = paintSpec(t, P, { px: px * g01(0.5 + (t.hm - 1.4) * 0.3, 0.45, 1), lost: t.lost * 0.9, dust: 0.3 }), im = put(s.add.image(x, y - 4, addTex(s, `alb${i}`, p.bare)).setOrigin(p.cx / p.bare.width, p.base / p.bare.height));
      const nm = put(s.add.text(x, y + 14, s.tr(`name.${i}`), { fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: me ? '#ffe2a0' : '#fff4e2' }).setOrigin(0.5)); if (nm.width > cw - 10) nm.setScale((cw - 10) / nm.width);
      for (let q = 0; q < t.stars; q++) put(s.add.image(x + (q - (t.stars - 1) / 2) * 22, y - 10, 'star').setScale(0.2).setTint(0xffd257));
      if (me) { im.setScale(0); s.tweens.add({ targets: im, scale: 1, delay: 450, duration: 700, ease: 'Elastic.easeOut' }); s.time.delayedCall(480, () => { s.snd('ft.thunk', 0.7, 1.2); s.snd('ding', 0.6, 1.2); buzz(25); }); if (isNew) { const n = put(s.add.text(x, y - ch + 54, s.tr('fresh'), { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: '#ffc25c', stroke: '#1d2333', strokeThickness: 6 }).setOrigin(0.5).setAngle(-6)); s.tweens.add({ targets: n, scale: 1.12, duration: 600, yoyo: true, repeat: -1 }); } }
    }
    const rows: [string, string, string][] = [['tall', `${(A.best.tall ?? 0).toFixed(1).replace('.', s.tr('dot'))} ${s.tr('m')}`, 'tall'], ['combo', `×${A.best.combo ?? 0}`, 'combo'], ['whole', `${A.best.whole ?? 0}%`, 'whole'], ['cones', `${A.best.cones ?? 0}`, 'cones'], ['finds', `${Object.keys(A.finds).length}/${FINDS.length}`, '']];
    rows.forEach(([key, v, r], i) => { const y = y1 - recH + 24 + i * 37; put(s.add.text(56, y, s.tr(`b.${key}`), { fontFamily: FONT_UI, fontSize: '26px', color: '#cfdcf5' }).setOrigin(0, 0.5)); const vt = put(s.add.text(W - 56, y, v, { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: rec[r] ? '#ffc25c' : '#fff4e2' }).setOrigin(1, 0.5)); if (rec[r]) { const st = put(s.add.image(W - 56 - vt.width - 26, y, 'star').setScale(0.3).setTint(0xffd257)); s.tweens.add({ targets: st, angle: 360, scale: 0.36, duration: 900, ease: 'Back.easeOut' }); } });
    box.y = 60; box.alpha = 0; s.tweens.add({ targets: box, y: 0, alpha: 1, duration: 320, ease: 'Cubic.easeOut' });
    doneAt = { x: W / 2, y: s.ui.bottom - 62 }; const b = glassButton(s, P, doneAt.x, doneAt.y, s.tr('done'), () => { b.destroy(); box.destroy(); s.talk.hush(); s.finish(A); }).setDepth(2210);
  };

  // it slowly sags back while you change your grip
  let sway = 0; s.tick((dt) => { sway += dt; if (ph === 'raise') { if (!last && k > 0) k = Math.max(0, k - dt * 0.05); const e = k * k * (3 - 2 * k), want = -76 + 74 * e; tree.angle += (want - tree.angle) * Math.min(1, dt * 14); } else if (ph !== 'open') tree.angle = Math.sin(sway * 1.1) * 0.25; });
  s.expose({ stage: 'yard', H, get ph() { return ph; }, get k() { return k; }, lamps: lamps.map((l) => ({ x: l.x, y: l.y })), get lit() { return lit; }, btn: { x: W / 2, y: s.ui.bottom - 62 }, quality: R.quality, match: R.match, cond: R.cond, get said() { return s.talk.last; }, tree: { x: TX, y: B, h: TH } });
}
