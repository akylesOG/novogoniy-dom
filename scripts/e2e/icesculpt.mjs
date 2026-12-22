// Scripted run of the ICE SCULPTURE chore (village pond). Run:
//   node scripts/e2e/icesculpt.mjs [--lang en] [--time 17:00] [--design swan] [--tag -x] [--full]
// Uses ?sculptFast=1 (wide tolerance, easy polish, short lanterns) unless --full. Polls window.__icesculpt:
// pick the design card → trace the dotted outline with a finger → chunks crumble → rub to polish → drag onto the stand →
// lanterns light → result card → Continue → pond lobby, asserts the save (made + gallery).
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const design = arg('design', 'swan');
const tag = arg('tag', '');
const full = process.argv.includes('--full');

const h = await startHarness();
try {
  const params = { time, lang };
  if (!full) params.sculptFast = '1';
  const g = await h.open('chore:icesculpt', params);
  const S = () => g.eval(() => window.__icesculpt);
  const shot = (name) => g.shot(`icesculpt${tag}-${name}`);
  let s = await S();
  console.log(`H=${s.H} state=${s.state} design=${design}`);
  await g.wait(600);
  await shot('0-pick');
  const t0 = Date.now();
  const guard = () => { if (Date.now() - t0 > 8 * 60 * 1000) throw new Error('timeout: ' + JSON.stringify({ ...s, outline: undefined })); };
  const waitState = async (st) => { while ((s = await S()).state !== st) { guard(); await g.wait(120); } };

  // 1. pick the design
  const card = s.cards.find((c) => c.id === design && !c.locked);
  assert.ok(card, 'design card present');
  await g.tap(card.x, card.y);
  await waitState('trace');
  await g.wait(700);

  // 2. trace the dotted outline (once around), shot mid-way
  const pts = s.outline;
  const path = [...pts, pts[0], pts[1], pts[2]].map((p) => [p.x, p.y]);
  // chunked passes (so we stop as soon as the outline is carved)
  const chunk = 40;
  let shotT = false;
  for (let i = 0; i < path.length - 1 && (s = await S()).state === 'trace'; i += chunk - 1) {
    guard();
    await g.drag(path.slice(i, i + chunk), 12, 2);
    if (!shotT && (await S()).covered > 0.3) { shotT = true; await shot('1-trace'); }
  }
  await g.wait(350);
  s = await S();
  console.log(`traced: covered ${s.covered} acc ${s.acc.toFixed(2)} state ${s.state}`);
  assert.ok(s.state !== 'trace', 'outline carved');
  await shot('2-crumble');

  // 3. polish by rubbing
  await waitState('polish');
  await g.wait(300);
  const { x: px, y: py } = s.polish;
  let k = 0, shotP = false;
  while ((s = await S()).state === 'polish') {
    guard();
    const sx = [0, 0.35, -0.35, 0, 0][k % 5] * 160, sy = [0, -0.4, 0.3, 0.55, -0.7][k++ % 5] * 160;
    await g.circle(px + sx, py + sy, full ? 50 : 80, full ? 3 : 2);
    if (!shotP && s.polish.pct > 0.2) { shotP = true; await shot('3-polish'); }
  }

  // 4. drag onto the stand
  await waitState('place');
  await g.wait(700);
  await shot('4-place');
  s = await S();
  await g.drag([[s.sculpt.x, s.sculpt.y], [(s.sculpt.x + s.target.x) / 2, (s.sculpt.y + s.target.y) / 2], [s.target.x, s.target.y]], 16, 8);
  await waitState('light');
  await g.wait(1100);
  await shot('5-lit');
  await waitState('end');
  console.log(`done: acc ${s.acc.toFixed(2)}`);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:icesculpt').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 90000 });
  await g.wait(2500);
  await shot('6-result');
  await g.tap(360, s.H / 2 + 190);
  await g.page.waitForFunction(() => ['pond', 'map'].includes(window.__sceneReady), null, { timeout: 90000 });
  const save = await g.save();
  assert.equal(save.chores.icesculpt.timesDone, 1, 'timesDone');
  assert.ok(save.chores.icesculpt.bestStars >= 1, 'stars ≥ 1');
  const st = save.chores.icesculpt.state;
  assert.ok(st.made[design] >= 1, `made ${design}`);
  assert.equal(st.gallery[0].design, design, 'gallery');
  console.log(`✓ icesculpt: ${save.chores.icesculpt.bestStars}★, made ${JSON.stringify(st.made)}, acc ${st.gallery[0].acc}`);
} finally {
  await h.close();
}
