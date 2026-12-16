// Scripted play-through of the midnight finale. Run: node scripts/e2e/finale.mjs [--lang en] [--skip-live]
//  1. rehearsal (?finaleFast=1): start → write a scribble → burn the note → drop the ash → drink → fireworks → Continue → hub
//  2. live mode (?date=2026-12-31&time=23:59): chime 12 is scheduled on real midnight; waits for chime 1 (23:59:27), plays, sees midnight
//  3. after midnight (?date=2027-01-01&time=00:03): straight to fireworks
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const skipLive = process.argv.includes('--skip-live');

const h = await startHarness();

async function play(g, tag) {
  const F = () => g.eval(() => window.__finale);
  const T = () => g.eval(() => window.__finale.targets());
  const waitFor = (fn, a, timeout = 60000) => g.page.waitForFunction(fn, a, { timeout, polling: 50 });

  await waitFor(() => window.__finale.step === 'write', null, 90000);
  let t = await T();
  const p = t.paper;
  const zig = [];
  for (let i = 0; i <= 8; i++) zig.push([p.x + 30 + i * 22, p.y + 50 + (i % 2 ? 50 : 0)]);
  await g.drag(zig, 16, 4);
  await g.drag([[p.x + 40, p.y + 120], [p.x + 120, p.y + 100], [p.x + 180, p.y + 125]], 16, 6);
  await g.shot(`finale-${tag}-2-write`);
  await waitFor(() => window.__finale.step === 'burn');
  await g.wait(300);

  t = await T();
  const n = t.note, f = t.flame;
  await g.drag([[n.x, n.y], [n.x - 40, n.y - 80], [f.x, f.y - 30 + t.lift]], 16, 10);
  await waitFor(() => window.__finale.step === 'burning');
  await g.wait(250);
  await g.shot(`finale-${tag}-3-burn`);
  await waitFor(() => window.__finale.step === 'drop');
  await g.wait(300);

  t = await T();
  const a = t.ash, gl = t.glass;
  await g.drag([[a.x, a.y], [a.x + 120, a.y - 120], [gl.x, gl.rim + 30 + t.lift]], 16, 10);
  await waitFor(() => window.__finale.step === 'drink');
  await g.shot(`finale-${tag}-4-glass`);

  for (let i = 0; i < 10 && !(await F()).done; i++) await g.hold(gl.x, gl.y, 1500);
  assert.ok((await F()).done, 'drank');
}

try {
  // ───────── 1. rehearsal
  const g = await h.open('chore:finale', { time: '22:00', lang, finaleFast: '1' });
  const F = () => g.eval(() => ({ ...window.__finale }));
  let s = await F();
  assert.equal(s.mode, 'rehearsal');
  assert.equal(s.step, 'intro');
  assert.equal(s.interval, 1200);
  await g.shot('finale-r-1-intro');
  const st = await g.eval(() => window.__finale.targets().start);
  await g.tap(st.x, st.y);
  await play(g, 'r');
  s = await F();
  console.log('rehearsal: drank at chime', s.chime, 'quality', s.quality);
  await g.page.waitForFunction(() => window.__finale.view === 'sky', null, { timeout: 90000 });
  await g.wait(1500);
  for (const [x, y] of [[200, 420], [520, 560], [380, 680]]) { await g.tap(x, y); await g.wait(150); }
  await g.wait(1100);
  await g.shot('finale-r-5-fireworks');
  await g.page.waitForFunction(() => !!window.__finale.targets().continue, null, { timeout: 30000 });
  const c = await g.eval(() => window.__finale.targets().continue);
  await g.tap(c.x, c.y);
  await g.wait(2500);
  await g.shot('finale-r-6-result');
  const H = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 30; i++) {
    if (await g.eval(() => window.__sceneReady === 'hub')) break;
    await g.tap(360, H / 2 + 190);
    await g.wait(1500);
  }
  await g.waitForScene('hub', 30000);
  const save = await g.save();
  assert.equal(save.chores.finale.timesDone, 1);
  assert.ok(save.chores.finale.bestStars >= 1, 'stars');
  console.log('rehearsal ok: stars', save.chores.finale.bestStars);
  await g.page.close();

  // ───────── 3. after midnight
  const a = await h.open('chore:finale', { date: '2027-01-01', time: '00:03', lang });
  s = await a.eval(() => ({ ...window.__finale }));
  assert.equal(s.mode, 'after');
  assert.equal(s.view, 'sky');
  assert.equal(s.step, 'fireworks');
  await a.wait(2500);
  await a.shot('finale-after-fireworks');
  await a.page.close();

  // ───────── 2. live (takes ~70 s: real midnight is 60 s after page load)
  if (!skipLive) {
    const l = await h.open('chore:finale', { date: '2026-12-31', time: '23:59', lang });
    const info = () => l.eval(() => ({ ...window.__finale, origin: performance.timeOrigin, wall: Date.now() }));
    s = await info();
    assert.equal(s.mode, 'live');
    assert.equal(s.interval, 3000);
    // the fake clock started at 23:59:00 when the page loaded → real midnight ≈ timeOrigin + 60 s
    const expected = s.origin + 60000 - s.wall;
    console.log('live: msToChime12', s.msToChime12, 'expected ≈', Math.round(expected), 'msToMidnight', s.msToMidnight);
    assert.ok(Math.abs(s.msToChime12 - expected) < 2500, 'chime 12 lands on midnight');
    assert.ok(Math.abs(s.msToChime12 - s.msToMidnight) < 50);
    assert.ok(Math.abs(s.msToChime1 - (s.msToChime12 - 33000)) < 50, 'chime 1 at 23:59:27');
    await l.shot('finale-live-1-intro');
    const ls = await l.eval(() => window.__finale.targets().start);
    await l.tap(ls.x, ls.y);
    await l.page.waitForFunction(() => window.__finale.step === 'wait', null, { timeout: 5000 });
    await l.wait(1000);
    await l.shot('finale-live-2-wait');
    await l.page.waitForFunction(() => window.__finale.chime >= 1, null, { timeout: 40000 });
    s = await info();
    console.log('live: chime 1 at clock', s.clock);
    assert.match(s.clock, /^23:59:2[7-9]$/);
    await play(l, 'live');
    s = await info();
    console.log('live: drank at chime', s.chime, 'clock', s.clock, 'quality', s.quality);
    await l.page.waitForFunction(() => window.__finale.view === 'sky', null, { timeout: 60000 });
    s = await info();
    assert.equal(s.chime, 12);
    await l.wait(2500);
    await l.shot('finale-live-5-fireworks');
    await l.page.close();
  }
} finally {
  await h.close();
}
