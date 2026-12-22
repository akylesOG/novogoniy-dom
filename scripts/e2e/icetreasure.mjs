// Scripted run of the ICE TREASURES chore (village pond). Run:
//   node scripts/e2e/icetreasure.mjs [--lang en] [--time 17:00] [--seq coin,key,leaf,amber] [--tag -x] [--full]
// Uses ?iceFast=1 (big brush, lower thresholds, 2 hammer hits) unless --full. Polls window.__icetreasure:
// swipe the snow off → polish the frost in circles → tap each clear item with the hammer → result card → Continue → pond lobby,
// asserts the save (found collection).
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const seq = arg('seq', 'coin,key,leaf,amber');
const tag = arg('tag', '');
const full = process.argv.includes('--full');

const h = await startHarness();
try {
  const params = { time, lang, iceSeq: seq };
  if (!full) params.iceFast = '1';
  const g = await h.open('chore:icetreasure', params);
  const S = () => g.eval(() => window.__icetreasure);
  const shot = (name) => g.shot(`icetreasure${tag}-${name}`);
  let s = await S();
  console.log(`H=${s.H} state=${s.state} seq=${seq}`);
  await shot('0-start');
  const t0 = Date.now();
  const guard = () => { if (Date.now() - t0 > 10 * 60 * 1000) throw new Error('timeout: ' + JSON.stringify(s)); };
  const { x, y, w, h: ph } = s.patch;

  // 1. brush the snow away (zig-zag swipes); shot mid-way
  let row = 0, shotB = false;
  while ((s = await S()).state === 'brush') {
    guard();
    const yy = y + 50 + (row++ % 8) * ((ph - 100) / 7);
    await g.drag([[x + 40, yy], [x + w / 2, yy + 20], [x + w - 40, yy]], 10, 8);
    if (!shotB && s.snowPct > 0.3) { shotB = true; await shot('1-brush'); }
  }
  await g.wait(600);

  // 2. polish the frost with circles
  let shotP = false;
  const spots = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.7], [0.75, 0.7], [0.5, 0.5]];
  let k = 0;
  while ((s = await S()).state === 'polish') {
    guard();
    const [fx, fy] = spots[k++ % spots.length];
    await g.circle(x + w * fx, y + ph * fy, full ? 60 : 90, full ? 3 : 2);
    if (!shotP && s.frostPct > 0.3) { shotP = true; await shot('2-polish'); }
  }
  await g.wait(900);
  await shot('3-clear');

  // 3. chip every item free
  let shotC = false;
  while (!(s = await S()).done) {
    guard();
    const it = s.items.find((i) => !i.done && i.ready && i.hits < s.needHits);
    if (it) {
      await g.tap(it.x, it.y);
      await g.wait(700);
      if (!shotC && it.hits >= 0) { shotC = true; await shot('4-chip'); }
    } else await g.wait(100);
  }
  console.log(`done: found ${s.found.join(',')} misses ${s.misses}`);
  assert.equal(s.found.length, 4, '4 items');
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:icetreasure').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 90000 });
  await g.wait(2500);
  await shot('5-result');
  await g.tap(360, s.H / 2 + 190);
  await g.page.waitForFunction(() => ['pond', 'map'].includes(window.__sceneReady), null, { timeout: 90000 });
  const save = await g.save();
  assert.equal(save.chores.icetreasure.timesDone, 1, 'timesDone');
  assert.ok(save.chores.icetreasure.bestStars >= 1, 'stars ≥ 1');
  const found = save.chores.icetreasure.state.found;
  for (const it of seq.split(',')) assert.ok(found[it] >= 1, `collection has ${it}`);
  console.log(`✓ icetreasure: ${save.chores.icetreasure.bestStars}★, found ${JSON.stringify(found)}, misses ${s.misses}`);
} finally {
  await h.close();
}
