// Scripted run of the FISHING chore (village pond) — a full sunset session. Run:
//   node scripts/e2e/fishing.mjs [--lang en] [--time 17:00] [--seq perch,pike,bottle,gold,bream] [--fishTime 120] [--tag -x] [--full]
// Uses ?fishFast=1 (short drill / waits / reels, long bite window) unless --full. Polls window.__fishing:
// swirl to drill → line drops → hold to jig → tap one nibble too early → tap the bite → hold/release on the tension meter
// → drag each fish (one wrong basket first: bounce-back) into bucket / crate, golden fish back into the hole
// → read the bottle card → switch bait, tea break, drill a 2nd hole → sunset → result card → Continue → pond lobby.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const seq = arg('seq', 'perch,pike,bottle,gold,bream');
const fishTime = arg('fishTime', '120');
const tag = arg('tag', '');
const full = process.argv.includes('--full');

const h = await startHarness();
try {
  const params = { time, lang, fishSeq: seq, fishTime };
  if (!full) params.fishFast = '1';
  const g = await h.open('chore:fishing', params);
  const S = () => g.eval(() => window.__fishing);
  const shot = (name) => g.shot(`fishing${tag}-${name}`);
  const toCss = (x, y) => g.eval(([gx, gy]) => {
    const c = window.__game.canvas.getBoundingClientRect(), s = c.width / window.__game.scale.width;
    return [c.left + gx * s, c.top + gy * s];
  }, [x, y]);
  let down = false;
  const press = async (x, y) => { if (down) return; const [px, py] = await toCss(x, y); await g.page.mouse.move(px, py); await g.page.mouse.down(); down = true; };
  const release = async () => { if (!down) return; await g.page.mouse.up(); down = false; await g.wait(30); };
  const drill = async () => {
    const t = Date.now();
    let s;
    while ((s = await S()).state === 'drill') {
      if (Date.now() - t > 60000) throw new Error('drill timeout: ' + JSON.stringify(s));
      await g.circle(s.holeX, s.holeY, 90, 1);
    }
  };

  let s = await S();
  console.log(`H=${s.H} state=${s.state} seq=${seq} dayFish=${s.dayFish}`);
  await shot('0-start');
  await drill();
  await g.wait(600);

  const t0 = Date.now();
  const shots = new Set();
  const once = async (k, fn) => { if (!shots.has(k)) { shots.add(k); await fn(); } };
  let early = false, wrong = false, bait = false, tea = false, hole2 = false;
  while (!(s = await S()).done) {
    if (Date.now() - t0 > 5 * 60 * 1000) throw new Error('timeout: ' + JSON.stringify(s));
    if (process.env.FISH_DEBUG && s.state !== globalThis.__ps) { globalThis.__ps = s.state; console.log(((Date.now() - t0) / 1000).toFixed(1), s.state, s.target, 'left', s.timeLeft, 'loose', s.loose.length, 'cat', s.cat.state); }
    const WX = 360, WY = s.waterTop + 200; // open water: no hole, no UI
    const fishN = s.caught.filter((k) => !['boot', 'mitten', 'bottle'].includes(k)).length;
    if (s.card) { await release(); await once('card', () => shot('4-card')); await g.tap(360, s.H / 2); await g.wait(300); continue; }
    if (s.loose.length && ['idle', 'wait', 'busy'].includes(s.state)) {
      await release();
      const it = s.loose[0];
      if (!wrong && it.dest !== 'hole') {
        wrong = true;
        const w = s.targets[it.dest === 'bucket' ? 'crate' : 'bucket'];
        await g.drag([[it.x, it.y], [(it.x + w.x) / 2, w.y - 80], [w.x, w.y]], 14, 6);
        await g.wait(250);
        await shot('3-wrong-basket');
        await g.wait(500);
        continue;
      }
      const d = it.dest === 'hole' ? s.holes[s.active] : s.targets[it.dest];
      await g.drag([[it.x, it.y], [(it.x + d.x) / 2, Math.min(it.y, d.y) - 80], [d.x, d.y]], 14, 6);
      await g.wait(350);
      continue;
    }
    if (s.state === 'idle') {
      await release();
      if (fishN >= 3 && !hole2) {
        hole2 = true;
        await g.tap(s.holes[2].x, s.holes[2].y);
        await g.wait(150);
        await drill();
        console.log('drilled a 2nd hole');
      } else await g.tap(WX, WY);
      await g.wait(120);
    } else if (s.state === 'wait') {
      if (!bait && fishN >= 1) { bait = true; await release(); const b = s.baits.find((x) => x.b === 'lure'); await g.tap(b.x, b.y); await g.wait(200); continue; }
      if (!tea && fishN >= 2) { tea = true; await release(); await g.tap(s.thermos.x, s.thermos.y); await g.wait(200); continue; }
      if (s.nibbling) {
        await release();
        if (!early) { early = true; await g.tap(WX, WY); await g.wait(200); await shot('1-early'); }
      } else { await press(WX, WY); await g.wait(40); }
    } else if (s.state === 'bite') {
      await release();
      await g.tap(WX, WY);
    } else if (s.state === 'reel') {
      if (s.tension < 0.72) await press(WX, WY); else await release();
      if (s.tension > 0.6 && s.target === 'pike') await once('reel', () => shot('2-reel-pike'));
      await g.wait(15);
    } else { await release(); await g.wait(60); }
  }
  await release();
  console.log(`done: caught ${s.caught.join(',')} escapes ${s.escapes} snaps ${s.snaps} bucket ${s.bucketN} crate ${s.crateN} score ${s.score} q ${s.quality}`);
  for (const sp of seq.split(',')) assert.ok(s.caught.includes(sp), `caught ${sp}`);
  assert.ok(early && wrong && bait && tea && hole2, 'all side paths exercised');
  assert.ok(s.holes.filter((x) => x.drilled).length >= 2, '2 holes drilled');
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:fishing').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 90000 });
  await g.wait(2500);
  await shot('5-result');
  await g.tap(360, s.H / 2 + 190);
  await g.page.waitForFunction(() => ['pond', 'map'].includes(window.__sceneReady), null, { timeout: 90000 });
  const save = await g.save();
  const st = save.chores.fishing.state;
  assert.equal(save.chores.fishing.timesDone, 1, 'timesDone');
  assert.ok(save.chores.fishing.bestStars >= 1, 'stars ≥ 1');
  for (const sp of seq.split(',').filter((k) => !['boot', 'mitten', 'bottle'].includes(k))) assert.ok(st.book[sp] >= 1, `book has ${sp}`);
  assert.ok(st.best.pike >= 40, 'pike record in cm');
  if (seq.includes('bottle')) assert.ok(st.finds.bottle >= 1, 'bottle found');
  if (seq.includes('gold')) assert.ok(st.finds.wish >= 1, 'golden fish released → wish');
  assert.ok(st.total >= s.caught.filter((k) => !['boot', 'mitten', 'bottle'].includes(k)).length - 1, 'lifetime total (fish only)');
  assert.equal(g.errors.length, 0, 'no page errors: ' + g.errors.join('\n'));
  console.log(`✓ fishing: ${save.chores.fishing.bestStars}★, book ${JSON.stringify(st.book)}, best ${JSON.stringify(st.best)}, finds ${JSON.stringify(st.finds)}`);
} finally {
  await h.close();
}
