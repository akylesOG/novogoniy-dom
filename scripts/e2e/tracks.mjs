// Scripted run of the TRACKS chore («Чьи следы?», forest). Run:
//   node scripts/e2e/tracks.mjs [--lang en] [--time 22:00] [--seq fox,hare] [--night moon] [--safari] [--tag -x]
// ?trkFast=1 (gentle senses, quick walks) + fixed trkSeed. Polls window.__tracks:
// empty notebook open/close → one wrong suspect → right suspect → one wrong exit (gag) → right exit → creep (freeze when watched, black grouse
// bursts out: tap) → get as close as possible → tap the moments → notebook page → … → result card → Continue → forest lobby.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const seq = arg('seq', 'fox,hare'), night = arg('night', 'moon'), tag = arg('tag', ''), animals = seq.split(',');
const h = await startHarness({ safari: process.argv.includes('--safari') });
try {
  const g = await h.open('chore:tracks', { time: arg('time', '22:00'), lang: arg('lang', 'ru'), trkFast: '1', trkSeed: '5', trkSeq: seq, trkNight: night, trkGrouse: '1' });
  const S = () => g.eval(() => window.__tracks);
  const seen = new Set(), once = async (k) => { if (!seen.has(k)) { seen.add(k); await g.shot(`tracks${tag}-${k}`); } };
  const css = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left, c.top, c.width / window.__game.scale.width]; });
  let down = false;
  const press = async (x, y) => { await g.page.mouse.move(css[0] + x * css[2], css[1] + y * css[2]); if (!down) { await g.page.mouse.down(); down = true; } };
  const release = async () => { if (down) { await g.page.mouse.up(); down = false; } };
  const towards = async (s, q, r) => { const dx = q.x - s.kid.x, dy = q.y - s.kid.y, d = Math.hypot(dx, dy) || 1; await press(s.kid.x + dx / d * r, s.kid.y + dy / d * r); };

  let s, book = false, wrongGuess = false, wrongExit = false, grouse = false, prev = '';
  const t0 = Date.now();
  while (!(s = await S())?.done) {
    if (Date.now() - t0 > 5 * 60 * 1000) throw new Error('timeout: ' + JSON.stringify(s));
    if (!s) { await g.wait(50); continue; }
    if (s.state + s.qi !== prev) { prev = s.state + s.qi; await release(); console.log(((Date.now() - t0) / 1000).toFixed(1), s.state, s.target); }
    if (s.state === 'book') { await g.wait(1500); await once('1-notebook'); await g.tap(s.closeBtn.x, s.closeBtn.y); await g.wait(150); assert.equal((await S()).state, 'track', 'notebook closes'); continue; }
    if (s.state === 'track') {
      if (!book) { book = true; await once('0-start'); await g.tap(s.bookBtn.x, s.bookBtn.y); await g.wait(100); assert.equal((await S()).state, 'book', 'notebook opens'); continue; }
      if (s.chips.length === 3 && s.guessed !== 'right') {
        await release(); await g.wait(700);
        const c = wrongGuess ? s.chips.find((q) => q.ok) : s.chips.find((q) => !q.ok && !q.out); wrongGuess = true;
        await g.tap(c.x, c.y); await g.wait(200); if (c.ok) await once('2-guess'); continue;
      }
      if (s.wrongs) { if (!wrongExit) { wrongExit = true; await release(); } }
      const e = s.exits.find((q) => (wrongExit ? q.ok : !q.ok));
      await towards(s, { x: e.x, y: s.kid.y > s.T + 160 && Math.abs(e.x - s.kid.x) > 60 ? s.T + 150 : e.y - 30 }, 160);
    } else if (s.state === 'walk') { if (s.wrongs && !seen.has('3-wrong-exit')) { await g.wait(750); await once('3-wrong-exit'); } }
    else if (s.state === 'stealth') {
      if (s.grouse) { await release(); await once('5-grouse'); await g.wait(150); await g.tap(360, s.H / 2); grouse = true; await g.wait(200); continue; }
      if (s.mode === 'watch') { await release(); if (s.tier) await once('4-watched'); }
      else if (s.mound && s.mound.y < s.kid.y + 30) await towards(s, s.mound, 260);
      else await towards(s, s.animal, 260);
    } else if (s.state === 'show') {
      const m = s.moments.find((q) => s.showT >= q.peak - 0.05 && s.showT < q.b && !s.shots.some((x) => x[0] === q.id));
      if (m) { await g.tap(360, 500); await once('6-show-' + s.target); await g.wait(200); }
    } else if (s.state === 'page' && s.tap) { await g.wait(1000); await once('7-page-' + s.target); await g.tap(360, s.H - 200); }
    await g.wait(20);
  }
  await release();
  console.log('results', JSON.stringify(s.results), 'q', s.quality.toFixed(2), 'moments', JSON.stringify(s.book.sk));
  assert.ok(wrongExit && wrongGuess && book, 'side paths exercised');
  assert.deepEqual(s.results.map((r) => r.sp), animals, 'every trail played');
  assert.ok(s.results.every((r) => !r.fled), 'nobody fled');
  assert.ok(grouse && s.book.sk['grouse.boom'] === 3, 'black grouse sketched');
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:tracks').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 60000 });
  await g.wait(2200); await once('8-result');
  await g.tap(360, s.H / 2 + 190);
  await g.waitForScene('forest', 60000); await g.wait(400);
  const save = await g.save(), rec = save.chores.tracks;
  assert.equal(rec.timesDone, 1, 'timesDone'); assert.ok(rec.bestStars >= 1, 'stars');
  for (const a of animals) assert.ok(Object.keys(rec.state.sk).some((k) => k.startsWith(a + '.')), `notebook has ${a}`);
  assert.ok(rec.state.near > 0, 'record distance');
  const left = await g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('tracks.')));
  assert.deepEqual(left, [], 'textures freed');
  assert.equal(g.errors.length, 0, 'no page errors: ' + g.errors.join('\n'));
  console.log(`✓ tracks: ${rec.bestStars}★, ${Object.keys(rec.state.sk).length} moments, nearest ${rec.state.near} steps`);
} finally { await h.close(); }
