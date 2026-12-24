// Scripted evening at the GLASSBLOWER (fair): workshop → order → turn, heat, breathe, pull → silver → dip → paint → cap → reaction → cabinet → pay → fair lobby. Run:
//   node scripts/e2e/glass.mjs [--lang en] [--order cat] [--made 9] [--mould onion] [--quality 2] [--short] [--pop] [--tag -x]
// Real mouse only; it reads window.__glass to know where things are. --pop overblows the first bubble on purpose.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; }, has = (k) => process.argv.includes(`--${k}`);
const tag = arg('tag', ''), order = arg('order', 'cat'), made = Number(arg('made', '0')), mould = arg('mould'), h = await startHarness({ safari: has('short') });
try {
  const params = { time: '22:00', lang: arg('lang', 'ru'), glOrder: order, glSeed: '3' }; if (made) params.glMade = String(made); if (arg('quality')) params.quality = arg('quality');
  const g = await h.open('chore:glass', params), G = () => g.eval(() => { const q = window.__glass; return { stage: q.stage, pos: q.pos, info: JSON.parse(JSON.stringify(q.info)), lathe: q.lathe, H: q.H }; }), shot = (n) => g.shot(`glass${tag}-${n}`);
  const box = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left, c.top, c.width / window.__game.scale.width]; }), mv = (x, y) => g.page.mouse.move(box[0] + x * box[2], box[1] + y * box[2]), dn = () => g.page.mouse.down(), up = () => g.page.mouse.up();
  const until = async (f, what, ms = 20000) => { const t = Date.now(); for (;;) { const s = await G(); if (f(s)) return s; if (Date.now() - t > ms) throw new Error(`timeout: ${what} ${JSON.stringify(s)}`); await g.wait(40); } }, stage = (n) => until((s) => s.stage === n, n), tapAt = async (k) => { const p = (await G()).pos[k]; assert.ok(p, `no ${k}`); await g.tap(p[0], p[1]); };
  await g.page.waitForFunction(() => window.__glass?.ready); await until((s) => s.info.sel === 0 && s.info.who, 'order'); await g.wait(600); await shot('1-workshop'); const w = (await G()).info.who.indexOf(order); if (w > 0) { await tapAt('who' + w); await g.wait(400); } await tapAt('take');

  // molten: turn, breathe, pull
  let s = await stage('shape'); await g.wait(500); await tapAt('wish'); await g.wait(400); await shot('2-gather'); await tapAt('wish'); const Y = Math.min(s.H - 330, s.info.gy + 330), X = 560;
  const turn = async (n = 1) => { for (let k = 0; k < n; k++) { await mv(X, Y - 110); await dn(); for (let i = 1; i <= 12; i++) { await mv(X, Y - 110 + i * 24); await g.wait(13); } await up(); await g.wait(30); } };
  const breathe = async (ms, stop = () => false) => { await mv(X, Y); await dn(); const t = Date.now(); while (Date.now() - t < ms && !stop((await G()).info)) await g.wait(30); await up(); };
  if (has('pop')) { for (let i = 0; i < 6 && !(await G()).info.busy; i++) { await turn(1); await breathe(2500, (q) => q.busy > 0); } assert.ok((await G()).info.busy > 0, 'it popped'); await g.wait(250); await shot('2b-pop'); await until((q) => q.info.busy <= 0, 'a new gather'); assert.equal(await g.eval(() => window.__glass.save.shards), 1); }
  await turn(2); s = await G(); assert.ok(Math.abs(s.info.omega) > 4, `it turns (${s.info.omega})`);
  if (mould) { const p = s.pos[mould]; await g.drag([p, [360, s.info.gy + 200], [300, s.info.gy + 60]], 14, 10); await until((q) => q.info.mould === mould, 'mould on'); await breathe(6000, (q) => !q.mould); await shot('3-mould'); s = await until((q) => !q.info.mould, 'pressed', 9000); }
  else {
    await breathe(900); await shot('3-breath'); await g.drag([[s.info.bx, s.info.by + 110], [s.info.bx + 60, s.info.by + 110]], 14, 14); assert.ok((await G()).info.bx > s.info.bx + 40, 'burner moved'); await turn(1); await breathe(3500, (q) => q.R > 100);
    if (order === 'granny' || order === 'icicle' || order === 'frost') for (let i = 0; i < 4 && s.info.L < 400; i++) { s = await G(); await g.drag([[s.info.x0 + s.info.L - 10, s.info.gy + 40], [Math.min(700, s.info.x0 + s.info.L + 170), s.info.gy + 40]], 20, 34); await turn(1); s = await G(); }
    s = await G(); assert.ok(s.info.R > 60 && s.info.L > 110, `blown ${JSON.stringify(s.info)}`);
  }
  await shot('4-shape'); const shape = (await G()).info; await tapAt('cut');

  // silver: tilt until every wall is a mirror
  await stage('silver'); await until((q) => q.info.pour >= 1, 'poured'); const sy = (await G()).H * 0.62; await mv(360, sy); await dn(); for (let k = 0; k < 9 && !(await G()).info.full; k++) { for (let i = 0; i <= 24; i++) { await mv(360 + Math.sin((i / 24) * 6.283) * 235, sy + Math.cos((i / 24) * 6.283) * 60); await g.wait(26); } if (k === 0) { await mv(500, sy); await g.wait(250); await shot('5-silver'); } } await up(); s = await G(); assert.ok(s.info.full, `silvered ${s.info.cover}`); await g.wait(700); await shot('6-mirror'); await tapAt('next');

  // colour
  await stage('dip'); await g.wait(500); const dye = { cat: 2, granny: 1, horse: 0, icicle: 1, frost: 1 }[order] ?? 0; await tapAt('dye' + dye); await mv(360, 700); await dn(); for (let i = 1; i <= 34; i++) { await mv(360, 700 + i * 13); await g.wait(24); } await g.wait(700); await shot('7-dip'); for (let i = 34; i >= 0; i--) { await mv(360, 700 + i * 13); await g.wait(24); } await up(); await g.wait(500); await shot('8-dyed'); await tapAt('next');

  // paint: a ring, a wave, dots
  await stage('paint'); await g.wait(700); const at = async (t, f = () => 0, ms = 3900) => { const l = (await G()).lathe, y = l.y + l.L * t + 118, n = Math.round(ms / 30); await mv(l.x + 14, y); await dn(); for (let i = 0; i <= n; i++) { await mv(l.x + 14, y + f(i / n)); await g.wait(26); } await up(); };
  await tapAt('pot0'); await at(0.42); const ink = order === 'cat' ? 2 : 1; await tapAt('t.broad'); await tapAt('pot' + ink); await at(0.62, (k) => Math.sin(k * 31) * 24); await shot('9-paint'); await tapAt('t.dots'); await tapAt('pot0'); await at(0.8); if ((await G()).pos['t.varn']) { await tapAt('t.varn'); await at(0.26, (k) => Math.sin(k * 9) * 16, 3600); await tapAt('t.glit'); await g.wait(200); const l = (await G()).lathe; await mv(l.x, l.y + 150); await dn(); await g.wait(3300); await shot('10-glitter'); await up(); }
  const look = await g.eval(() => { const l = { ...window.__glass.look }; return l; }); console.log('look', JSON.stringify(look)); assert.ok(look.strokes >= 3, 'strokes'); assert.ok(look.rings >= 1, 'a still brush draws a ring'); await tapAt('next');

  s = await stage('result'); await g.wait(2600); await shot('11-result'); const last = await g.eval(() => window.__glass.last); console.log('piece', JSON.stringify({ n: last.o.n, st: last.o.st, f: last.o.f, r: last.r, bytes: JSON.stringify(last.o).length }), 'shape', JSON.stringify(shape)); await tapAt('home');
  await stage('lobby'); await g.wait(1300); await shot('12-workshop'); await tapAt('cabinet'); await stage('cabinet'); await g.wait(900); await tapAt('cell0'); await until((q) => q.info.open, 'taken from the shelf'); await g.wait(500); await shot('13-cabinet');
  const rows = await g.eval(() => { const c = window.__game.scene.getScene('chore:glass').rows; return [c.left + 46, c.top + 38]; }); await g.tap(...rows); await until((q) => !q.info.open, 'back on the shelf'); await g.tap(...rows); await stage('lobby'); await g.wait(300); await g.tap(...rows);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:glass').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 15000 }); await g.wait(1300); await shot('14-card'); await g.tap(360, s.H / 2 + 190); await g.page.waitForFunction(() => window.__sceneReady === 'fair', null, { timeout: 60000 }); await g.wait(1200); await shot('15-fair');
  const c = (await g.save()).chores.glass, left = await g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('glass.'))); assert.equal(c.timesDone, 1); assert.equal(c.state.orn.length, 1); assert.equal(c.state.fair.ornaments.length, 1); assert.deepEqual(left, [], 'textures freed'); assert.equal(g.errors.length, 0, g.errors.join('\n')); console.log(`✓ glass: ${c.bestStars}★ ${order}`);
} finally { await h.close(); }
