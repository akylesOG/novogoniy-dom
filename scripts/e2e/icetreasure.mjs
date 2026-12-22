// Scripted run of the ICE TREASURES hunt (village pond). Run:
//   node scripts/e2e/icetreasure.mjs [--lang en] [--time 17:00] [--seq soldier,key,leaf] [--map seed] [--tag -x] [--full] [--no-legend]
// Uses ?iceFast=1 (big brush, one hit per ice block, 3× slower thin ice) unless --full; ?iceMap=seed fixes the map, ?iceLegend=1 adds the music box.
// Polls window.__icetreasure: map → fisherman hint → slip on thin ice → for each spot: slide there, find it (magnifier or knocking), brush, polish,
// pick, chisel → shelf → result card → Continue → pond lobby; asserts the save.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru'), time = arg('time', '17:00'), seq = arg('seq', 'soldier,key,leaf'), map = arg('map', 'e2e'), tag = arg('tag', '');
const full = process.argv.includes('--full'), legend = !process.argv.includes('--no-legend');

const h = await startHarness();
try {
  const params = { time, lang, iceSeq: seq, iceMap: map, iceLegend: legend ? '1' : '0' };
  if (!full) params.iceFast = '1';
  const g = await h.open('chore:icetreasure', params);
  const S = () => g.eval(() => window.__icetreasure);
  const shot = (name) => g.shot(`icetreasure${tag}-${name}`);
  const t0 = Date.now();
  let s = await S();
  const guard = () => { if (Date.now() - t0 > 45 * 60 * 1000) throw new Error('timeout: ' + JSON.stringify(s)); };
  const log = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
  const until = async (ok) => { while (!ok(s = await S())) { guard(); await g.wait(60); } };
  console.log(`H=${s.H} ${s.spots.map((q) => `${q.item}: ${q.clue}${q.clear ? ' (clear)' : ''}`).join(' | ')}`);
  const total = legend ? 4 : 3;
  assert.equal(s.spots.length, total, 'number of treasures');
  await g.wait(700);
  await shot('0-map');
  await g.tap(360, s.H * 0.5);
  await until((q) => q.state === 'walk');
  await g.wait(400);

  // slide: finger down, steer towards the goal until close, lift (robust on very slow headless frames)
  const css = (x, y) => g.eval(([gx, gy]) => { const c = window.__game.canvas.getBoundingClientRect(), k = c.width / window.__game.scale.width; return [c.left + gx * k, c.top + gy * k]; }, [x, y]);
  const walkTo = async (gx, gy, near) => {
    let down = false;
    for (;;) {
      guard(); s = await S();
      const dx = gx - s.kid.x, dy = gy - s.kid.y, d = Math.hypot(dx, dy);
      if (s.state !== 'walk' || d < near) break;
      const k = Math.min(1, 230 / d);
      const [px, py] = await css(Math.max(20, Math.min(700, s.kid.sx + dx * k)), Math.max(230, Math.min(s.H - 320, s.kid.sy + dy * k)));
      await g.page.mouse.move(px, py);
      if (process.env.ICE_LOG) log(`${s.state} ${Math.round(s.kid.x)},${Math.round(s.kid.y)} v${Math.round(s.speed)} → ${Math.round(gx)},${Math.round(gy)}`);
      if (!down) { await g.page.mouse.down(); down = true; await g.wait(120); await g.page.mouse.move(px + 12, py); await g.page.mouse.move(px, py); }
      await g.wait(60);
    }
    if (down) await g.page.mouse.up();
    await g.wait(80);
    return (s = await S());
  };

  // the fisherman gives one hint
  while (!(s = await S()).hintUsed) {
    guard();
    s = await walkTo(s.fisher.x, s.fisher.y + 60, 170);
    log(`fisher: ${s.state} kid ${Math.round(s.kid.x)},${Math.round(s.kid.y)} slips ${s.slips}`);
    await g.wait(700); s = await S(); // let the scroll settle
    await g.tap(s.fisher.x + s.world.x - 10, s.fisher.y + s.world.y - 60);
    await g.wait(300);
  }
  assert.ok(s.spots.some((q) => q.hinted), 'a spot is marked');
  await g.wait(700);
  await shot('1-fisher');

  // stay on thin ice → cracks → slide back to the shore
  const t = s.thin[0];
  while ((s = await S()).slips === 0) {
    guard();
    const q = s.thin[0];
    const d = Math.hypot(t.x - s.kid.x, t.y - s.kid.y);
    if (d > 420) await walkTo(t.x, t.y, 330);
    else if (d > 215) { await g.tap(t.x + s.world.x, t.y + s.world.y); await g.wait(1500); } // a tap far away = go exactly there
    else if (d > 60 && s.speed < 5) await walkTo(s.kid.x < t.x ? t.x - 330 : t.x + 330, t.y, 60);
    else await g.wait(80);
    if (q.stress > 0.6 && !globalThis.shotThin) { globalThis.shotThin = true; await shot('2-thin'); }
  }
  await until((q) => q.state === 'walk');

  let first = true;
  for (let i = 0; i < total; i++) {
    let lensed = false;
    while (!(s = await S()).spots[i].seen) {
      guard();
      s = await walkTo(s.spots[i].x, s.spots[i].y, 120);
      if (s.state !== 'walk') { await g.wait(200); continue; } // slipped on the way
      await g.wait(700); s = await S();
      const sp = s.spots[i];
      if (sp.clear && !lensed) { // look through the clear window
        lensed = true;
        await g.tap(s.buttons.lens.x, s.buttons.lens.y);
        await g.wait(200); s = await S();
        const p = s.spots[i].scr;
        await g.drag([[p.x + 60, p.y + 180], [p.x, p.y + 120]], 30, 10);
        await g.hold(p.x, p.y + 120, 1600);
        if ((await S()).spots[i].seen) await shot('3-lens');
        await g.tap(s.buttons.lens.x, s.buttons.lens.y);
      } else await g.tap(sp.scr.x, sp.scr.y); // knock
      await g.wait(200);
    }
    if (i === 1) await shot('4-found');
    while ((s = await S()).state === 'walk') { guard(); await walkTo(s.spots[i].x, s.spots[i].y, 150); await g.wait(400); await g.tap(s.buttons.dig.x, s.buttons.dig.y); await g.wait(150); }

    console.log(`dig ${i + 1}/${total} at ${Math.round((Date.now() - t0) / 1000)}s`);
    const { cx, cy, x, y } = s.dig;
    for (let r = 0; (s = await S()).dig.st === 'brush'; r++) { guard(); const yy = y + 40 + (r % 7) * 73; await g.drag([[x + 30, yy], [cx, yy + 15], [x + 490, yy]], 10, 8); if (first && r === 1) await shot('5-brush'); }
    const c = [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73], [0.5, 0.5]];
    for (let r = 0; (s = await S()).dig.st === 'polish'; r++) { guard(); const [fx, fy] = c[r % 5]; await g.circle(x + 520 * fx, y + 520 * fy, full ? 60 : 85, full ? 3 : 2); }
    await g.wait(500);
    if (first) await shot('6-pick');
    if (i === 1) { await g.tap(s.dig.chisel.x, s.dig.chisel.y); await g.wait(100); await g.tap(cx, cy); await g.wait(400); assert.equal((await S()).dig.bumps, 1, 'hitting the find counts'); }
    while ((s = await S()).dig.st === 'chip') {
      guard();
      const k = s.dig.chunks.find((q) => !q.gone), tool = k.ring === 'out' ? 'pick' : 'chisel';
      if (s.dig.tool !== tool) { await g.tap(s.dig[tool].x, s.dig[tool].y); if (first && tool === 'chisel') await shot('7-chisel'); }
      await g.tap(k.x, k.y); await g.wait(240);
    }
    await g.wait(1200);
    if (first || i === total - 1) await shot(first ? '8-free' : '9-last');
    first = false;
    await until((q) => q.state !== 'dig');
  }
  await until((q) => q.state === 'shelf');
  await g.wait(1800);
  await shot('10-shelf');
  await g.tap(s.shelfBtn.x, s.shelfBtn.y);
  await until((q) => q.done);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:icetreasure').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 90000 });
  await g.wait(2500);
  await shot('11-result');
  await g.tap(360, s.H / 2 + 190);
  await g.page.waitForFunction(() => ['pond', 'map'].includes(window.__sceneReady), null, { timeout: 90000 });
  const rec = (await g.save()).chores.icetreasure;
  assert.equal(rec.timesDone, 1, 'timesDone');
  assert.ok(rec.bestStars >= 1, 'stars ≥ 1');
  for (const it of [...seq.split(','), ...(legend ? ['musicbox'] : [])]) assert.ok(rec.state.found[it] >= 1, `collection has ${it}`);
  assert.equal(rec.state.last.length, total, 'last run');
  console.log(`✓ icetreasure: ${rec.bestStars}★, found ${JSON.stringify(rec.state.found)}, slips ${s.slips}, ${Math.round((Date.now() - t0) / 1000)}s`);
} finally {
  await h.close();
}
