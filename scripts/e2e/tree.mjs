// Scripted play-through of the tree decorating chore. Run: node scripts/e2e/tree.mjs [--lang en] [--time 22:00]
// Hangs 7 ornaments (spread over the tiers), drapes a tinsel + a bead garland, puts the star on top, plugs in the
// lights, taps Done → Continue → hub (screenshot of the glowing tree), then reopens the chore to check the reload.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '22:00');

const h = await startHarness();
try {
  const g = await h.open('chore:tree', { time, lang });
  const info = () => g.eval(() => window.__tree());
  const waitFor = (fn, arg2, timeout = 60000) => g.page.waitForFunction(fn, arg2, { timeout, polling: 50 });

  let d = await info();
  assert.equal(d.step, 'ornaments');
  assert.equal(d.hung, 0);
  await g.shot('tree-1-start');

  // ── 1. ornaments: 7 different kinds, spread over the tiers (tier, index within tier)
  const pick = [[0, 1], [1, 0], [1, 3], [2, 2], [3, 1], [3, 4], [4, 3]];
  const byTier = (t) => d.anchors.map((a, i) => ({ ...a, i })).filter((a) => a.tier === t);
  for (let n = 0; n < pick.length; n++) {
    d = await info();
    const slot = d.slots.filter((s) => s.ready)[n];
    assert.ok(slot, 'slot ' + n);
    const [t, k] = pick[n];
    const a = byTier(t)[k];
    assert.ok(a.free, 'anchor free');
    const sx = slot.x, sy = slot.y;
    const ex = sx + (a.x - slot.px), ey = sy + (a.y - slot.py) + d.lift;
    await g.drag([[sx, sy], [sx, sy - 40], [(sx + ex) / 2, (sy + ey) / 2 - 60], [ex, ey]], 16, 8);
    await waitFor((m) => window.__tree().hung >= m, n + 1);
    await g.wait(250);
    if (n === 2) await g.shot('tree-2-ornaments');
  }
  // drop one off the tree: it floats back to the box (hung count unchanged)
  d = await info();
  const s0 = d.slots.filter((s) => s.ready)[7];
  await g.drag([[s0.x, s0.y], [s0.x - 10, s0.y - 80], [s0.x + 20, s0.y - 30]], 16, 6);
  await g.wait(700);
  assert.equal((await info()).hung, pick.length);
  await waitFor(() => window.__treeStep === 'tinsel');

  // ── 2. tinsel + bead garland
  const tr = d.tree;
  const across = (v0, v1, sag) => {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const s = i / 12;
      const v = v0 + (v1 - v0) * s + sag * Math.sin(Math.PI * s);
      const hw = 0.08 + 0.42 * v;
      pts.push([tr.x0 + tr.w * (0.5 + (s * 2 - 1) * hw * 0.9), tr.y0 + tr.h * v]);
    }
    return pts;
  };
  await g.tap(d.tools.tinsel.x, d.tools.tinsel.y);
  await waitFor(() => window.__tree().tool === 'tinsel');
  await g.drag(across(0.3, 0.42, 0.03), 16, 4);
  await waitFor(() => window.__tree().tinsel === 1);
  await g.drag(across(0.62, 0.7, 0.03), 16, 4);
  await waitFor(() => window.__tree().tinsel === 2);
  await g.tap(d.tools.garland.x, d.tools.garland.y);
  await waitFor(() => window.__tree().tool === 'garland');
  await g.drag(across(0.2, 0.26, 0.02), 16, 4);
  await waitFor(() => window.__tree().garland === 1);
  await g.drag(across(0.5, 0.56, 0.03), 16, 4);
  await waitFor(() => window.__tree().garland === 2);
  // undo the last bead garland, then draw it again
  d = await info();
  assert.ok(d.undo.visible);
  await g.tap(d.undo.x, d.undo.y);
  await waitFor(() => window.__tree().garland === 1);
  await g.drag(across(0.78, 0.84, 0.03), 16, 4);
  await waitFor(() => window.__tree().garland === 2);
  await g.wait(400);
  await g.shot('tree-3-strands');
  await g.tap(d.tools.garland.x, d.tools.garland.y); // put the beads down
  await waitFor(() => window.__tree().tool === null);
  await waitFor(() => window.__treeStep === 'topper');

  // ── 3. topper: drag the red star from the shelf onto the tip
  d = await info();
  const tp = d.toppers.find((t) => t.id === 'topper.redstar');
  const tsx = tp.x, tsy = tp.y - 30;
  const tex = tsx + (d.tip.x - tp.x), tey = tsy + (d.tip.y - tp.y) + d.lift;
  await g.drag([[tsx, tsy], [tsx - 40, tsy - 40], [tex, tey]], 16, 10);
  await waitFor(() => window.__tree().toppers.some((t) => t.onTip));
  await waitFor(() => window.__treeStep === 'lights');
  await g.wait(400);

  // ── 4. lights
  await g.tap(d.plug.x, d.plug.y);
  await waitFor(() => window.__tree().lightsOn === true);
  await waitFor(() => window.__treeStep === 'ready');
  await waitFor(() => window.__tree().done.visible === true);
  await g.wait(1800);
  await g.shot('tree-4-lit');
  d = await info();
  console.log('quality', d.quality);
  assert.ok(d.quality >= 0.7, 'quality ' + d.quality);

  // ── 5. Done → result → Continue → hub
  await g.tap(d.done.x, d.done.y);
  await waitFor(() => window.__treeStep === 'done');
  await g.wait(2500);
  await g.shot('tree-5-result');
  const H = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 30; i++) {
    if (await g.eval(() => window.__sceneReady === 'hub')) break;
    await g.tap(360, H / 2 + 190);
    await g.wait(1500);
  }
  await g.waitForScene('hub', 30000);
  await g.wait(2000);
  const save = await g.save();
  assert.equal(save.chores.tree.timesDone, 1);
  assert.ok(save.tree.ornaments.length >= 6, 'ornaments saved');
  assert.equal(save.tree.lightsOn, true);
  assert.equal(save.tree.topper, 'topper.redstar');
  assert.equal(save.tree.tinsel.length, 2);
  assert.equal(save.tree.garland.length, 2);
  console.log('✓ tree: stars =', save.stars, 'best =', save.chores.tree.bestStars, 'ornaments =', save.tree.ornaments.length);
  await g.shot(`tree-6-hub-${time.replace(':', '')}`);
  // close-up of the tree room in the hub
  const F = Math.round(H * 0.52 + 100) - 36;
  const clip = await g.eval(([x0, y0, w, hh]) => {
    const c = window.__game.canvas.getBoundingClientRect();
    const s = c.width / window.__game.scale.width;
    return { x: c.left + x0 * s, y: c.top + y0 * s, width: w * s, height: hh * s };
  }, [330, F - 290, 240, 300]);
  await g.page.screenshot({ path: 'tests/shots/e2e/tree-7-hub-zoom.png', clip, scale: 'device' });
  console.log('tests/shots/e2e/tree-7-hub-zoom.png');

  // ── 6. reopen the chore from the hub: decoration reloads
  await g.tap(503, F - 112);
  await g.waitForScene('chore:tree', 30000);
  await g.wait(1500);
  d = await info();
  assert.equal(d.hung, save.tree.ornaments.length);
  assert.equal(d.lightsOn, true);
  assert.equal(d.tinsel, 2);
  assert.ok(d.toppers.some((t) => t.onTip));
  assert.equal(d.done.visible, false, 'no Done until something changes');
  assert.ok(d.redo.visible);
  await g.shot('tree-8-reopened');
  console.log('✓ tree reopened with the saved decoration');
} finally {
  await h.close();
}
