// Scripted night at the CAMPFIRE (forest): build → light → blow → feed, cook and serve whoever comes → wood from the dark → dawn → guest book → result card → forest lobby. Run:
//   node scripts/e2e/campfire.mjs [--lang en] [--seed 7] [--night 0..] [--weather wind|sleet|wet|match|calm] [--fire big|quiet|lazy] [--gifts] [--met 8] [--len 80] [--speed 1] [--full] [--short] [--tag -x]
// The player is a bot that only uses the finger; it reads window.__campfire. --full = a real night (190 s); --fire lazy = lights it and does nothing more.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; }, has = (k) => process.argv.includes(`--${k}`);
const tag = arg('tag', ''), full = has('full'), fire = arg('fire', 'big'), h = await startHarness({ safari: has('short') });
try {
  const params = { time: arg('time', '22:00'), lang: arg('lang', 'ru'), cfSeed: arg('seed', '7'), cfSpeed: arg('speed', '1') }; if (!full) params.cfLen = arg('len', '80'); for (const [k, v] of [['night', 'cfNight'], ['weather', 'cfWeather'], ['met', 'cfMet'], ['guest', 'cfGuest']]) if (arg(k)) params[v] = arg(k); if (has('gifts')) params.cfGifts = '1';
  const g = await h.open('chore:campfire', params), T0 = Date.now();
  const F = () => g.eval(() => { const { scene, sim, ...o } = window.__campfire; return JSON.parse(JSON.stringify(o)); }), shot = (n) => g.shot(`campfire${tag}-${n}`);
  const until = async (fn, what, ms = 30000) => { const t = Date.now(); let s; while (!fn((s = await F()))) { if (Date.now() - t > ms) throw new Error(`timeout: ${what} ${JSON.stringify(s)}`); await g.wait(40); } return s; };
  const box = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left, c.top, c.width / window.__game.scale.width]; }), mv = (x, y) => g.page.mouse.move(box[0] + x * box[2], box[1] + y * box[2]);
  let s = await F(); const X = s.FX, Y = s.FY, LIFT = 74, SP = Number(params.cfSpeed), first = !Number(params.cfNight ?? 0);
  const put = async (k, dx, dy) => { const q = (await F()).slots[k]; if (!q?.n) return false; await g.drag([[q.x, q.y], [X + dx, Y + 90], [X + dx, Y + dy + LIFT]], 14, 7); return true; };
  const match = async () => { const q = (await F()).slots.match; if (!q.n) return; const at = await g.eval(() => { const b = window.__campfire.sim.pieces.filter((p) => ['bark', 'resin'].includes(p.kind)).map((p) => ({ x: (p.ax + p.bx) / 2, y: (p.ay + p.by) / 2 })).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]; return b ?? { x: 0, y: -12 }; }), mx = X + at.x, my = Y + at.y + 96; await mv(q.x, q.y); await g.page.mouse.down(); for (let i = 1; i <= 14; i++) { await mv(q.x + ((mx - q.x) * i) / 14, q.y + ((my - q.y) * i) / 14); await g.wait(14); } for (let i = 0; i < 60 && !(await F()).lit; i++) await g.wait(50); await g.wait(1200 / SP); await g.page.mouse.up(); };
  await g.wait(400); await shot('1-start');

  // build and light
  await put('bark', -8, -10); await put('bark', 22, -14); if (!first) for (const x of [-46, 46, -22, 22]) await put('stick', x, -96); s = await F(); assert.ok(s.pieces >= (first ? 6 : 5), `wood is in the ring (${s.pieces})`);
  await match(); s = await until((q) => q.lit, 'lit'); await g.drag([[X - 200, Y + 20], [X - 30, Y - 10]], 30, 14); await shot('2-lit');

  // the night
  const log = [], served = new Set(); let n = 0, wood = 0, went = false, shotGuest = false, tMood = {}, lastT = s.t, book = false;
  while (fire !== 'lazy' && !(s = await F()).over) {
    if (Date.now() - T0 > 400000) throw new Error('night timeout ' + JSON.stringify(s)); tMood[s.mood] = (tMood[s.mood] ?? 0) + s.t - lastT; lastT = s.t; for (const q of s.guests) if (!log.some((l) => l.id === q.id)) log.push({ id: q.id, t: Math.round(s.t) }); for (const id of Object.keys(s.fresh)) { const l = log.find((q) => q.id === id); if (l && !l.happy) l.happy = Math.round(s.t); }
    const want = s.guests.filter((q) => q.state === 'want'); if (want.length && !shotGuest && want[0].prog >= 0) { shotGuest = true; await g.wait(2600 / SP); await shot('3-guest'); continue; }
    if (!s.lit && s.embers < 0.3) { await put('bark', 0, -10); await put('stick', -30, -90); await put('stick', 30, -90); await match(); continue; }
    if (want.length && !book && s.t > 20) { book = true; await g.tap(s.bookBtn.x, s.bookBtn.y); const b = await until((q) => q.book, 'book'); await g.wait(500); await shot('4-book'); await g.tap(b.book.btn.x, b.book.btn.y); await until((q) => !q.book, 'book closed'); continue; }
    if (!went && s.t > s.len * 0.42 && (s.light > 0.35 || fire === 'quiet') && !s.toast) { went = true; await g.tap(s.slots.go.x, s.slots.go.y); await until((q) => q.woods.scroll > 715, 'woods'); await shot('5-woods'); for (const f of (await F()).woods.finds.slice(0, 3)) { await g.drag([[360, s.FY], [f.x, f.y]], 14, 8); await g.wait(450); await g.tap(f.x, f.y); await g.wait(300); } const w = (await F()).woods; assert.ok(w.bag >= 2, `wood found (${w.bag})`); if (w.open) await g.tap(w.back.x - 720, w.back.y); await until((q) => q.woods.scroll < 1, 'home'); continue; }
    let did = false;
    for (const q of want) {
      if (q.want === 'potato') { const p = s.potatoes.find((o) => o.cook >= 1); if (p) { await g.drag([[p.x, p.y], [q.x, q.y + 40]], 14, 14); did = true; } else if (!s.potatoes.length) did = await put('potato', 34, -6); }
      else if (q.want === 'toast') { if (s.toast?.cook >= 1) { await g.drag([[s.toast.x, s.toast.y], [q.x, q.y + 40]], 14, 14); did = true; } else if (!s.toast) did = await put('toast', 96, -120); }
      else if (q.want === 'tea') { if (s.tea.herb !== q.herb && s.slots[q.herb]?.n) { const o = s.slots[q.herb]; await g.drag([[o.x, o.y], [s.kettle.x, s.kettle.y + LIFT]], 14, 12); await g.wait(260); did = true; } else if (s.tea.heat >= 1) { await g.drag([[s.kettle.x, s.kettle.y], [q.x, q.y + 30]], 14, 14); await g.wait(400); did = true; } }
      else if (q.want === 'rowan') { const o = s.slots.rowan; if (o.n) { await g.drag([[o.x, o.y], [q.x, q.y + 37]], 14, 14); did = true; } } else if (q.want === 'cone') { did = await put('cone', 0, -80); await g.wait(500); }
      if (did) break;
    }
    if (did) continue; const goal = fire === 'quiet' ? 0.35 : 0.6; if (s.light < goal && n++ % 3 === 0) { const k = (fire === 'quiet' ? ['stick', 'cone', 'stick'] : ['stick', 'log', 'stick', 'round', 'stick', 'cone', 'bough'])[wood++ % (fire === 'quiet' ? 3 : 7)]; await put(k, wood % 2 ? -40 : 40, -100); } await g.wait(350 / SP);
  }
  s = await until((q) => q.over, 'dawn', 400000); await g.wait(3300 / SP); await shot('6-dawn'); s = await until((q) => q.book, 'last page', 20000); await g.wait(500); await shot('7-book');
  console.log(`night over after ${((Date.now() - T0) / 1000).toFixed(0)}s, ${s.weather}, quality ${s.quality.toFixed(2)}, guests ${JSON.stringify(log)}, moods ${JSON.stringify(Object.fromEntries(Object.entries(tMood).map(([k, v]) => [k, Math.round(v)])))}, left ${JSON.stringify(Object.fromEntries(Object.entries(s.slots).map(([k, v]) => [k, v.n])))}`);
  await g.tap(s.book.btn.x, s.book.btn.y); await g.page.waitForFunction(() => window.__game.scene.getScene('chore:campfire').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 30000 }); await g.wait(1400 / SP); await shot('8-result');
  await g.tap(360, s.H / 2 + 190); await g.page.waitForFunction(() => window.__sceneReady === 'forest', null, { timeout: 60000 }); await g.wait(800); await shot('9-lobby');
  const c = (await g.save()).chores.campfire, left = await g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('campfire.') || k.startsWith('forest.campfire')));
  assert.equal(c.timesDone, 1); assert.deepEqual(left, [], 'textures freed'); if (fire !== 'lazy') { assert.ok(c.bestStars >= 2, `stars ${c.bestStars}`); assert.ok(Object.keys(c.state.seen).length >= 1, 'somebody was happy'); } assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log(`✓ campfire: ${c.bestStars}★ seen ${JSON.stringify(c.state.seen)} gifts ${Object.keys(c.state.gifts)}`);
} finally { await h.close(); }
