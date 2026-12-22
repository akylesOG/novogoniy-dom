// Scripted run of the ICE SCULPTURE chore (village pond). Run:
//   node scripts/e2e/icesculpt.mjs [--lang en] [--time 17:00] [--design swan] [--tag -x] [--full] [--basic]
// Uses ?sculptFast=1 (big tools, low thresholds, short shows) unless --full, and ?sculptAll=1 (engraver + torch unlocked) unless --basic.
// Polls window.__icesculpt: pick the design → hold to pour, release in the band → saw each guide cut back and forth
// → chisel (place + strike) until carved → rasp along the outline → engrave every dotted stroke → polish in circles
// → tap a lantern + "Light up" → tap for the photo → result card → Continue → pond lobby; asserts the save (made + gallery).
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const design = arg('design', 'swan');
const tag = arg('tag', '');
const full = process.argv.includes('--full');
const basic = process.argv.includes('--basic');

const h = await startHarness();
try {
  const params = { time, lang };
  if (!full) params.sculptFast = '1';
  if (!basic) params.sculptAll = '1';
  const g = await h.open('chore:icesculpt', params);
  const S = () => g.eval(() => window.__icesculpt);
  const shot = (name) => g.shot(`icesculpt${tag}-${name}`);
  const toCss = (x, y) => g.eval(([gx, gy]) => { const c = window.__game.canvas.getBoundingClientRect(), s = c.width / window.__game.scale.width; return [c.left + gx * s, c.top + gy * s]; }, [x, y]);
  let s = await S();
  console.log(`H=${s.H} state=${s.state} design=${design}`);
  await g.wait(600);
  await shot('0-pick');
  const t0 = Date.now();
  const guard = () => { if (Date.now() - t0 > 8 * 60 * 1000) throw new Error('timeout: ' + JSON.stringify({ ...s, rasp: undefined, engrave: undefined })); };
  const waitState = async (st) => { while ((s = await S()).state !== st) { guard(); await g.wait(120); } };
  const P = (p) => [p.x, p.y];

  // 1. pick the design
  const card = s.cards.find((c) => c.id === design && !c.locked);
  assert.ok(card, 'design card present');
  await g.tap(card.x, card.y);
  await waitState('pour');
  await g.wait(500);

  // 2. hold to pour, let go inside the band
  const [px, py] = await toCss(s.pour.x, s.pour.y);
  await g.page.mouse.move(px, py); await g.page.mouse.down();
  let shotPour = false;
  while ((s = await S()).pour.level < s.pour.lo + 0.01) { guard(); if (!shotPour && s.pour.level > 0.5) { shotPour = true; await shot('1-pour'); } await g.wait(16); }
  await g.page.mouse.up();
  console.log(`poured to ${s.pour.level}`);
  const sawOrChisel = s.flow[1];
  await waitState(sawOrChisel);
  await g.wait(300);

  // 3. saw every guide cut
  if (sawOrChisel === 'saw') {
    let shotSaw = false;
    while ((s = await S()).state === 'saw') {
      guard();
      if (!s.saw.seg) { await g.wait(100); continue; }
      const [a, b] = s.saw.seg;
      await g.drag([P(a), P(b), P(a), P(b), P(a)], 10, 6);
      if (!shotSaw) { shotSaw = true; await g.wait(150); await shot('2-saw'); }
      await g.wait(200);
    }
    console.log(`sawn: ${s.saw.cuts} cuts, saw ★ ${s.ratings.saw?.toFixed(2)}`);
    await waitState('chisel');
  }

  // 4. chisel: lift if the chisel sits elsewhere, place at the suggested spot, strike
  let strikes = 0, shotCh = false;
  while ((s = await S()).state === 'chisel') {
    guard();
    const n = s.chisel.next;
    if (!n) { await g.wait(100); continue; }
    if (s.chisel.tip && Math.hypot(s.chisel.tip.x - n.x, s.chisel.tip.y - n.y) > 12) await g.tap(360, s.block.y - 90); // lift
    await g.tap(n.x, n.y);
    await g.tap(n.x, n.y);
    if (++strikes === 4 && !shotCh) { shotCh = true; await shot('3-chisel'); }
    await g.wait(60);
  }
  console.log(`chiselled: ${strikes} strikes, dmg ${s.chisel.dmg}, chisel ★ ${s.ratings.chisel?.toFixed(2)}`);

  // 5. rasp along the outline, back and forth
  if (s.flow.includes('rasp')) {
    await waitState('rasp');
    await g.wait(300);
    const path = s.rasp.path.map(P);
    let i = 0, shotR = false;
    while ((s = await S()).state === 'rasp') {
      guard();
      const seg = path.slice(i, i + 10); if (seg.length < 2) { i = 0; continue; }
      await g.drag([...seg, ...seg.slice().reverse(), ...seg], 8, 2);
      i = (i + 9) % path.length;
      if (!shotR && (await S()).rasp.prog > 0.2) { shotR = true; await shot('4-rasp'); }
    }
    console.log(`rasped: rasp ★ ${s.ratings.rasp?.toFixed(2)}`);
  }

  // 6. engrave each dotted stroke
  if (s.flow.includes('engrave')) {
    await waitState('engrave');
    await g.wait(300);
    while ((s = await S()).state === 'engrave') {
      guard();
      const st = s.engrave.stroke;
      if (!st.length) { await g.wait(100); continue; }
      await g.drag(st.map(P), 12, 2);
      if (s.engrave.idx === 1) await shot('5-engrave');
      await g.wait(120);
    }
    console.log(`engraved: engrave ★ ${s.ratings.engrave?.toFixed(2)} on ${s.engrave.on} off ${s.engrave.off}`);
  }

  // 7. polish in circles
  await waitState('polish');
  await g.wait(300);
  let k = 0, shotP = false;
  while ((s = await S()).state === 'polish') {
    guard();
    const sx = [0, 0.35, -0.35, 0, 0][k % 5] * 160, sy = [0, -0.4, 0.3, 0.55, -0.7][k++ % 5] * 160;
    await g.circle(s.polish.x + sx, s.polish.y + sy, full ? 50 : 80, full ? 3 : 2);
    if (!shotP && (await S()).polish.pct > 0.2) { shotP = true; await shot('6-polish'); }
  }

  // 8. lanterns: recolour one, light up
  await waitState('light');
  await g.wait(800);
  s = await S();
  await g.tap(s.lanterns[0].x, s.lanterns[0].y);
  await g.tap(s.lanterns[0].x, s.lanterns[0].y);
  await g.tap(s.lightBtn.x, s.lightBtn.y);
  await g.wait(1200);
  await shot('7-lit');

  // 9. photo → card → gallery → result
  await waitState('photo');
  await g.tap(s.center.x, s.center.y);
  await g.wait(450);
  await shot('8-photo');
  s = await S();
  console.log(`done: quality ${s.quality.toFixed(2)} ratings ${JSON.stringify(s.ratings)}`);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:icesculpt').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 90000 });
  await g.wait(2500);
  await shot('9-result');
  await g.tap(360, s.H / 2 + 190);
  await g.page.waitForFunction(() => ['pond', 'map'].includes(window.__sceneReady), null, { timeout: 90000 });
  const save = await g.save();
  assert.equal(save.chores.icesculpt.timesDone, 1, 'timesDone');
  assert.ok(save.chores.icesculpt.bestStars >= 1, 'stars ≥ 1');
  const st = save.chores.icesculpt.state;
  assert.ok(st.made[design] >= 1, `made ${design}`);
  assert.equal(st.gallery[0].design, design, 'gallery');
  assert.ok(g.errors.length === 0, 'no page errors: ' + g.errors.join('\n'));
  console.log(`✓ icesculpt: ${save.chores.icesculpt.bestStars}★, made ${JSON.stringify(st.made)}, acc ${st.gallery[0].acc}, score ${st.gallery[0].score}`);
} finally {
  await h.close();
}
