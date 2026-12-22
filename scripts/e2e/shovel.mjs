// Scripted play-through of the yard-work (snow shovelling) chore. Run:
//   node scripts/e2e/shovel.mjs [--lang en] [--time 17:00] [--run 0..n] [--tag -x] [--full]
// ?shovelFast=1 (no shovel lag, big loads, lower thresholds) unless --full; --run previews a replay level (layout + storm).
// Polls window.__shovel(): push + flick onto piles on each route, sand open ice, sweep the steps, drink the tea,
// pat the hill, pour the slide, ride, result card → hub; asserts the save.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const full = process.argv.includes('--full'), tag = arg('tag', '');
const params = { time: arg('time', '17:00'), lang: arg('lang', 'ru'), date: '2026-12-22' };
if (!full) params.shovelFast = '1';
if (arg('run')) params.shovelRun = arg('run');

const h = await startHarness();
try {
  const g = await h.open('chore:shovel', params);
  const S = () => g.eval(() => window.__shovel());
  // software rendering is very slow on a busy machine: the camera is only on for screenshots (game logic runs regardless)
  const cam = (v) => g.eval((v) => { window.__game.scene.getScenes(true)[0].cameras.main.setVisible(v); }, v);
  const shot = async (n, off = true) => { await cam(true); await g.wait(1200); await g.shot(`shovel${tag}-${n}`); if (off) await cam(false); };
  const t0 = Date.now();
  let s = await S();
  const brief = () => JSON.stringify({ step: s.step, tool: s.tool, load: s.load, goals: s.goals, pct: s.pct, ices: s.ices, slips: s.slips, throws: s.throws });
  const verbose = process.argv.includes("--verbose");
  const guard = () => { if (Date.now() - t0 > 25 * 60 * 1000) throw new Error('timeout ' + brief()); };
  const idle = async () => { do { guard(); await g.wait(40); s = await S(); } while (s.busy); };
  const pick = async (tool) => { if (s.tool === tool) return; const o = s.slots.find((q) => q.tool === tool); await g.tap(o.x, o.y); s = await S(); assert.equal(s.tool, tool); };
  const dump = async () => { // flick toward the nearest pile
    if (s.load < 2 || s.step !== 'clear') return;
    const { x, y } = s.held, p = [...s.piles].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    const d = Math.hypot(p.x - x, p.y - y) || 1, L = Math.min(150, d);
    await g.drag([[x, y], [x + ((p.x - x) / d) * L, y + ((p.y - y) / d) * L]], 0, 3);
    await idle();
    if (s.load >= 2) { await g.tap(p.x, p.y); await idle(); } // a tap on the pile also throws
  };
  const chores = async () => {
    for (;;) {
      s = await S(); guard();
      if (s.step !== 'clear') return;
      const ice = s.ices.find((i) => i.open && !i.sanded);
      if (ice) {
        await dump(); await pick('sand');
        if (!shots.ice) { shots.ice = 1; await g.wait(300); await shot('3-ice'); }
        await g.drag([[ice.x - 40, ice.y], [ice.x + 40, ice.y + 8], [ice.x - 40, ice.y - 8], [ice.x + 40, ice.y], [ice.x - 40, ice.y + 8]], 0, 2); await idle(); continue;
      }
      if (s.tea) { await g.wait(300); await shot('4-tea'); await g.tap(s.tea.x, s.tea.y); s = await S(); assert.ok(s.warm, 'tea warms'); continue; }
      return;
    }
  };
  const shots = {};
  await g.wait(700);
  await shot('1-start');

  // 1. paths: walk each route from the porch side, one stroke per shovel-load
  for (let k = 0; k < 4 && s.step === 'clear'; k++) {
    const id = s.routes[k].id;
    while (s.step === 'clear' && !s.goals[id]) {
      await chores();
      if (s.step !== 'clear' || s.goals[id]) break;
      const R = s.routes[k], order = k === 0 ? [...R.pts].reverse() : R.pts;
      await pick(R.narrow ? 'scoop' : 'pusher');
      const rem = s.remaining[k];
      if (!rem.length) { await g.wait(200); s = await S(); continue; }
      // the snowiest spot on the route: start just before it, then follow the route for a while
      const near = (p) => rem.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) < R.hw);
      const cnt = order.map((p) => near(p).length), i = cnt.indexOf(Math.max(...cnt));
      const seg = order.slice(Math.max(0, i - 2), i + (full ? 7 : 20)), rest = near(order[i]);
      const off = cnt[i] < 50 && rest.length ? rest.reduce((a, q) => a + q.x - order[i].x, 0) / rest.length : 0;
      const pts = (seg.length > 1 ? seg : order.slice(-3)).filter((_, j, a) => j % 4 === 0 || j === a.length - 1).map((p) => [p.x + off, p.y]);
      if (s.pct[k] > 0.8 && rem[0]) { const q = rem[Math.floor(rem.length / 2)]; pts.length = 0; pts.push([q.x, q.y + 40], [q.x, q.y], [q.x, q.y - 40]); }
      await g.drag(pts, 0, 2); // few moves: each one can cost a whole (slow) headless frame
      await idle();
      if (!shots.push && s.load > 5) { shots.push = 1; await shot('2-push'); }
      await dump();
      if (verbose) console.log(brief(), rem.length, JSON.stringify(pts.slice(0, 2)));
    }
    console.log(`${id}: done, ${(s.pct[k] * 100).toFixed(0)} %, throws ${s.throws} (on pile ${s.onPile}), slips ${s.slips}`);
  }
  // 2. steps with the broom
  await pick('broom');
  while (s.step === 'clear' && s.flakes.length) {
    const f = s.flakes[0];
    await g.drag([[f.x - 40, f.y], [f.x + 260, f.y], [f.x - 40, f.y]], 0, 3);
    await idle(); guard();
  }
  while ((s = await S()).step === 'clear') { await chores(); await g.wait(200); }
  assert.ok(s.onPile > 0, "flicks reach the piles");
  console.log(`cleared: ${(s.allPct * 100).toFixed(0)} %, hill ${s.hill.toFixed(2)}, finds ${s.items.filter((i) => i.found).length}/${s.items.length}, game clock ${(s.clock / 1000).toFixed(0)} s`);
  // 3. hill: pat → pour → ride
  while ((s = await S()).step !== 'pat') { guard(); await g.wait(150); }
  await g.wait(300); await shot('5-pat');
  while ((s = await S()).step === 'pat') { guard(); if (s.lumps.length) await g.tap(s.lumps[0].x, s.lumps[0].y); await g.wait(250); }
  assert.equal(s.step, 'pour');
  while ((s = await S()).step === 'pour') { guard(); await g.drag(s.lane.map((p) => [p.x, p.y]), 0, 1); }
  await g.wait(300); await shot('6-ride');
  await g.tap(s.piles[0].x, s.piles[0].y - 60);
  // game time is slow headless: poll, never fixed sleeps
  await g.page.waitForFunction(() => window.__shovel().step === 'done', null, { timeout: 60000 });
  await g.page.waitForFunction(() => JSON.parse(localStorage.getItem('cozy-ny.save') || '{}').chores?.shovel?.timesDone === 1, null, { timeout: 500000, polling: 250 });
  s = await S();
  await g.page.waitForFunction(() => window.__game.scene.getScenes(true)[0].children.list.some((o) => o.depth === 3001 && o.alpha > 0.95), null, { timeout: 500000, polling: 250 });
  await g.wait(1500); await shot('7-result', false);
  const H = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 60 && !(await g.eval(() => window.__sceneReady === 'hub')); i++) { await g.tap(360, H / 2 + 190); await g.wait(1200); }
  await g.waitForScene('hub', 30000);
  const save = await g.save(), c = save.chores.shovel;
  assert.equal(c.timesDone, 1); assert.ok(save.stars >= 1, 'stars');
  assert.ok(c.state.clearedPct >= 50, 'clearedPct saved'); assert.equal(c.state.day, c.doneOnDay); assert.equal(c.state.slides, 1);
  console.log(`✓ shovel: quality ${s.quality.toFixed(2)}, stars ${save.stars}, state ${JSON.stringify(c.state)}, ${((Date.now() - t0) / 1000).toFixed(0)} s wall`);
} finally {
  await h.close();
}
