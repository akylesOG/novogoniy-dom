// Scripted skate of the SKATING chore (village pond). Run:
//   node scripts/e2e/skating.mjs [--lang en] [--time 22:00] [--variant first|eight|pair|night|hockey] [--tag -x] [--full]
// Uses ?skateFast=1 (4 hoops, 3 stars, 1 puck goal) unless --full. Polls window.__skating and steers by holding the
// "finger" on the next target (friend → hoops → twirl → stars / lanterns / puck), double-taps for the twirl,
// waits for the result card, Continue → back to the POND lobby, asserts the save.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '12:00');
const variant = arg('variant', '');
const tag = arg('tag', variant ? `-${variant}` : '');
const full = process.argv.includes('--full');

const h = await startHarness();
try {
  const params = { time, lang };
  if (!full) params.skateFast = '1';
  if (variant) params.skateVariant = variant;
  const g = await h.open('chore:skating', params);
  const S = () => g.eval(() => window.__skating);
  const shot = (name) => g.shot(`skating${tag}-${name}`);
  const toCss = async (x, y) => g.eval(([gx, gy]) => {
    const c = window.__game.canvas.getBoundingClientRect(); const k = c.width / window.__game.scale.width;
    return [c.left + gx * k, c.top + gy * k];
  }, [x, y]);
  let down = false;
  const holdAt = async (x, y) => {
    const [px, py] = await toCss(x, y);
    await g.page.mouse.move(px, py);
    if (!down) { await g.page.mouse.down(); down = true; }
  };
  const release = async () => { if (down) { await g.page.mouse.up(); down = false; } };
  // Headless under load takes seconds per frame, so two Playwright taps arrive far apart; fire both taps in one go.
  const doubleTap = async (x, y) => {
    await release();
    const [px, py] = await toCss(x, y);
    await g.page.mouse.move(px, py);
    await g.eval(([cx, cy]) => {
      const c = window.__game.canvas;
      const o = { clientX: cx, clientY: cy, bubbles: true, cancelable: true, button: 0 };
      for (let i = 0; i < 2; i++) {
        c.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
        window.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 }));
      }
    }, [px, py]);
  };

  let s = await S();
  console.log(`H=${s.H} variant=${s.variant} figure=${s.figure} new=${s.isNew} goals=${s.goals.join(',')} hoops=${s.ringsTotal} cap=${s.cap}`);
  await shot('0-start');

  const near = (list) => list.slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
  const shots = new Set();
  const t0 = Date.now();
  while (!(s = await S()).done && s.state === 'play') {
    if (Date.now() - t0 > 12 * 60 * 1000) throw new Error('timeout skating: ' + JSON.stringify(s));
    if (s.ringsDone === 2 && !shots.has('ring')) { shots.add('ring'); await shot('1-hoops'); }
    if (s.figureDone && !shots.has('fig')) { shots.add('fig'); await g.wait(400); await shot('2-figure'); }
    let t = null;
    if (s.friend && !s.friend.joined) t = s.friend;
    else if (s.nextRing) t = s.nextRing;
    else if (s.spins < s.spinsNeed) {
      if (s.speed > 160) { await release(); await g.wait(150); continue; }
      await doubleTap(s.x, s.y - 40);
      await g.wait(500);
      if (!shots.has('spin')) { shots.add('spin'); await shot('3-twirl'); }
      continue;
    } else if (s.stars.length) t = near(s.stars);
    else if (s.lanterns.length) t = near(s.lanterns);
    else if (s.puck && s.goalsScored < s.pucksNeed) {
      if (s.puck.away) { await release(); await g.wait(100); continue; }
      const ux = s.net.x - s.puck.x, uy = s.net.y - s.puck.y, ul = Math.hypot(ux, uy) || 1;
      const bx = s.puck.x - (ux / ul) * 46, by = s.puck.y - (uy / ul) * 46;
      const behind = Math.hypot(s.x - bx, s.y - by) < 40;
      t = behind ? { x: s.net.x + 20, y: s.net.y } : { x: bx, y: by };
      if (!shots.has('puck')) { shots.add('puck'); await shot('4-puck'); }
    } else { await release(); await g.wait(200); continue; }
    await holdAt(t.x, t.y);
    await g.wait(40);
  }
  await release();
  console.log(`play done: hoops ${s.ringsDone}/${s.ringsTotal}, stars ${s.starsGot}/${s.starsTotal}, lanterns ${s.lit}/${s.lanternsTotal}, goals ${s.goalsScored}/${s.pucksNeed}, spins ${s.spins}, q=${s.quality}, gt=${s.gt}`);
  await g.page.waitForFunction(() => window.__skating.done, null, { timeout: 120000 });
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:skating').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 90000 });
  await g.wait(3000);
  await shot('5-result');
  await g.tap(360, s.H / 2 + 190);
  await g.waitForScene('pond', 90000);
  const save = await g.save();
  assert.equal(save.chores.skating.timesDone, 1, 'timesDone');
  assert.ok(save.chores.skating.bestStars >= 1, 'stars ≥ 1');
  assert.equal(save.chores.skating.state.variant, s.variant, 'variant saved');
  const pd = await g.eval(() => window.__pond);
  assert.ok(pd && pd.ready && pd.spots.includes('skating'), 'returned to the pond lobby');
  await g.wait(2500);
  await shot('6-pond');
  console.log(`✓ skating (${s.variant}/${s.figure}): rating ${save.chores.skating.bestStars}★, quality ${s.quality}, back in the pond lobby`);
} finally {
  await h.close();
}
