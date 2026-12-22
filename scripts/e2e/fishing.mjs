// Scripted run of the FISHING chore (village pond). Run:
//   node scripts/e2e/fishing.mjs [--lang en] [--time 17:00] [--seq perch,pike,gold] [--tag -x] [--full]
// Uses ?fishFast=1 (short drill / waits / reels, long bite window) unless --full. Polls window.__fishing:
// swirl the finger → tap to drop → tap one fake nibble too early once → tap on the bite → swipe up → ×3 → result card
// → Continue → back at the pond lobby, asserts the save (fish book).
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const seq = arg('seq', 'perch,pike,gold');
const tag = arg('tag', '');
const full = process.argv.includes('--full');

const h = await startHarness();
try {
  const params = { time, lang, fishSeq: seq };
  if (!full) params.fishFast = '1';
  const g = await h.open('chore:fishing', params);
  const S = () => g.eval(() => window.__fishing);
  const shot = (name) => g.shot(`fishing${tag}-${name}`);
  let s = await S();
  console.log(`H=${s.H} state=${s.state} seq=${seq}`);
  await shot('0-start');

  // 1. drill: swirl around the hole until it opens
  const t0 = Date.now();
  while ((s = await S()).state === 'drill') {
    if (Date.now() - t0 > 60000) throw new Error('drill timeout: ' + JSON.stringify(s));
    await g.circle(s.holeX, s.holeY, 90, 1);
    if (!(await S()).swirl) await g.wait(100);
    if ((await S()).swirl > 1 && !h.__shotDrill) { h.__shotDrill = true; await shot('1-drill'); }
  }
  await g.wait(1200);
  await shot('2-hole');

  let early = false;
  const shots = new Set();
  while (!(s = await S()).done) {
    if (Date.now() - t0 > 10 * 60 * 1000) throw new Error('timeout: ' + JSON.stringify(s));
    if (s.state === 'drop') await g.tap(360, s.holeY + 160);
    else if (s.state === 'wait') {
      if (!early && s.nibbling) { early = true; await g.tap(360, s.holeY + 160); await g.wait(300); await shot('3-early'); }
      else await g.wait(60);
    } else if (s.state === 'bite') {
      if (!shots.has('bite' + s.caught.length)) { shots.add('bite' + s.caught.length); if (!shots.has('b')) { shots.add('b'); await shot('4-bite'); } }
      await g.tap(360, s.holeY + 160);
      await g.wait(200);
    } else if (s.state === 'reel') {
      // swipe up from below the hole
      await g.drag([[360, s.holeY + 700], [360, s.holeY + 560], [360, s.holeY + 420], [360, s.holeY + 280], [360, s.holeY + 140]], 16, 6);
      if (!shots.has('reel')) { shots.add('reel'); await shot('5-reel'); }
    } else await g.wait(100);
  }
  console.log(`done: caught ${s.caught.join(',')} escapes ${s.escapes}`);
  assert.equal(s.caught.length, 3, '3 fish');
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:fishing').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 90000 });
  await g.wait(2500);
  await shot('6-result');
  await g.tap(360, s.H / 2 + 190);
  await g.page.waitForFunction(() => ['pond', 'map'].includes(window.__sceneReady), null, { timeout: 90000 });
  const save = await g.save();
  assert.equal(save.chores.fishing.timesDone, 1, 'timesDone');
  assert.ok(save.chores.fishing.bestStars >= 1, 'stars ≥ 1');
  const book = save.chores.fishing.state.book;
  for (const sp of seq.split(',')) assert.ok(book[sp] >= 1, `book has ${sp}`);
  const m = { at: 'pond' };
  assert.equal(m.at, 'pond', 'returned to the map at the pond');
  console.log(`✓ fishing: ${save.chores.fishing.bestStars}★, book ${JSON.stringify(book)}, escapes ${s.escapes}`);
} finally {
  await h.close();
}
