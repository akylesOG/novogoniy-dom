// Scripted play-through of the snow-shoveling chore. Run: node scripts/e2e/shovel.mjs [--lang en] [--time 17:00]
// Sweeps the path in zig-zag rows (center → edge, releasing past the edge tosses the snow onto the side piles),
// then mops up the remaining cells, sands the 3 steps, continues to the hub and checks the save.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');

const h = await startHarness();
try {
  const g = await h.open('chore:shovel', { time, lang });
  const info = () => g.eval(() => window.__shovel());
  const until = async (pred, what, timeout = 60000) => {
    const t0 = Date.now();
    for (;;) {
      const s = await info();
      if (pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify({ ...s, rows: undefined, remaining: s.remaining?.length })}`);
      await g.wait(150);
    }
  };
  const toCss = (pts) => g.eval((pts) => {
    const c = window.__game.canvas.getBoundingClientRect(); const k = c.width / window.__game.scale.width;
    return pts.map(([x, y]) => [c.left + x * k, c.top + y * k]);
  }, pts);
  /** Finger stroke through game-space points; optional screenshot mid-way (finger still down). */
  const stroke = async (pts, { steps = 5, ms = 10, shotAt = -1, shotName = '' } = {}) => {
    const css = await toCss(pts);
    await g.page.mouse.move(css[0][0], css[0][1]);
    await g.page.mouse.down();
    for (let i = 1; i < css.length; i++) {
      const [ax, ay] = css[i - 1], [bx, by] = css[i];
      for (let k = 1; k <= steps; k++) { await g.page.mouse.move(ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps); await g.wait(ms); }
      if (i === shotAt) { await g.wait(250); await g.shot(shotName); }
    }
    await g.page.mouse.up();
    await g.wait(60);
  };

  let s = await info();
  assert.equal(s.step, 'shovel');
  console.log(`depth ${s.depth.toFixed(2)}, items: ${s.items.map((i) => i.kind).join(', ')}`);
  await g.shot('shovel-1-start');

  const at = (y) => {
    const r = s.rows;
    for (let i = 1; i < r.length; i++) if (r[i].y >= y) { const t = (y - r[i - 1].y) / (r[i].y - r[i - 1].y); return { c: r[i - 1].c + (r[i].c - r[i - 1].c) * t, hw: r[i - 1].hw + (r[i].hw - r[i - 1].hw) * t, s: r[i - 1].s + (r[i].s - r[i - 1].s) * t }; }
    return r[r.length - 1];
  };

  // 1. zig-zag rows from the steps up to the gate: center → left edge, center → right edge
  let y = s.yBottom - 30, n = 0, shotPiles = false;
  while (y > s.yGate + 4) {
    const p = at(y);
    for (const side of [-1, 1]) {
      const pts = [[p.c + side * 6, y], [p.c + side * p.hw * 0.5, y + 2], [p.c + side * (p.hw + 40 * p.s), y]];
      const first = n === 0;
      await stroke(pts, first ? { shotAt: 1, shotName: 'shovel-2-pushing' } : {});
      n++;
    }
    s = await info();
    if (!shotPiles && s.throws >= 6) { shotPiles = true; await g.wait(500); await g.shot('shovel-3-piles'); }
    y -= Math.max(16, 92 * p.s);
  }
  s = await info();
  console.log(`after rows: ${(s.pct * 100).toFixed(1)} % (edges ${(s.edgePct * 100).toFixed(1)} %), throws ${s.throws}, stamps ${s.stamps}`);

  // 2. mop up whatever is left: short pushes through the remaining cells toward the nearer edge
  for (let pass = 0; pass < 80 && s.step === 'shovel'; pass++) {
    const rem = s.remaining;
    if (!rem.length) break;
    const c = rem[Math.floor(rem.length / 2)];
    const p = at(c.y);
    const side = c.x < p.c ? -1 : 1;
    await stroke([[p.c, c.y], [c.x, c.y], [p.c + side * (p.hw + 40 * p.s), c.y]]);
    s = await info();
  }
  s = await until((s) => s.step === 'sand', 'sand step');
  console.log(`clear: ${(s.pct * 100).toFixed(1)} % (edges ${(s.edgePct * 100).toFixed(1)} %), found: ${s.items.filter((i) => i.found).map((i) => i.kind).join(', ') || '-'}`);
  await g.wait(900);
  await g.shot('shovel-4-clear');

  // 3. sand the three steps
  for (let i = 0; i < 3; i++) {
    s = await info();
    const t = s.treads.find((t) => !t.sanded);
    await g.tap(t.x + (i - 1) * 60, t.y);
    await until((s) => s.treads.filter((t) => t.sanded).length === i + 1, `tread ${i + 1}`);
    if (i === 1) { await g.wait(500); await g.shot('shovel-5-sand'); }
  }
  s = await until((s) => s.step === 'done', 'done');
  await g.wait(900);
  await g.shot('shovel-6-done');
  console.log(`quality ${s.finalQ.toFixed(2)} (pct ${(s.pct * 100).toFixed(1)}, edges ${(s.edgePct * 100).toFixed(1)}, bonus ${s.bonusStar})`);

  // 4. result card → Continue → hub
  // complete() saves first, the result card follows (game time is slow headless → poll, never fixed sleeps)
  await g.page.waitForFunction(() => JSON.parse(localStorage.getItem('cozy-ny.save') || '{}').chores?.shovel?.timesDone === 1, null, { timeout: 120000, polling: 250 });
  await g.page.waitForFunction(() => window.__game.scene.getScenes(true)[0].children.list.some((o) => o.depth === 3001 && o.alpha > 0.95), null, { timeout: 120000, polling: 250 });
  await g.wait(1500);
  await g.shot('shovel-7-result');
  const H = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 60; i++) {
    if (await g.eval(() => window.__sceneReady === 'hub')) break;
    await g.tap(360, H / 2 + 190);
    await g.wait(1500);
  }
  await g.waitForScene('hub', 30000);
  const save = await g.save();
  assert.equal(save.chores.shovel.timesDone, 1, 'timesDone');
  assert.ok(save.stars >= 1, 'stars');
  assert.ok(save.chores.shovel.state?.clearedPct >= 92, 'clearedPct saved');
  assert.equal(save.chores.shovel.state?.day, save.chores.shovel.doneOnDay, 'day saved');
  await g.wait(2000);
  await g.shot('shovel-8-hub');
  console.log('✓ shovel: completed, stars =', save.stars, 'best =', save.chores.shovel.bestStars, 'state =', JSON.stringify(save.chores.shovel.state));
} finally {
  await h.close();
}
