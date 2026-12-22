// Scripted play-through of the SNOWBALL chore. Run: node scripts/e2e/snowball.mjs [--lang en] [--time 22:00]
// Reads live target positions from window.__snowball.info(), aims slingshot pull-backs at them via
// window.__snowball.pullFor(x, y), plays the full 20-ball round, then Continue → hub.
// Then (fresh pages, ?sbFast=1): Levels → level 1 cleared → snowflakes saved; Endless → score, game over → best saved.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '12:00');
const tag = arg('tag', '');

const h = await startHarness();
try {
  const g = await h.open('chore:snowball', { time, lang });
  const info = () => g.eval(() => window.__snowball.info());
  /** Poll the scene state (headless renders slowly, so never rely on fixed sleeps). */
  const until = async (pred, what, timeout = 30000) => {
    const t0 = Date.now();
    for (;;) {
      const s = await info();
      if (pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s)}`);
      await g.wait(100);
    }
  };
  const toPx = (x, y) => g.eval(([gx, gy]) => {
    const c = window.__game.canvas.getBoundingClientRect(); const k = c.width / window.__game.scale.width;
    return [c.left + gx * k, c.top + gy * k];
  }, [x, y]);
  const shot = (name) => g.shot(`snowball${tag}-${name}`);

  let s = await until((s) => s.ui.normal, 'mode picker');
  console.log('H =', s.H, 'phase =', s.phase, 'targets at start:', s.targets.map((t) => t.id).join(','));
  await shot('0-start');
  // 0. MODE PICKER → «Обычная»
  await g.tap(s.ui.normal.x, s.ui.normal.y);
  s = await until((s) => s.state === 'play' && s.mode === 'normal', 'normal mode');

  // 1. SCOOP — tap the pile to pack the first ball
  await g.tap(s.pile.x, s.pile.y);
  s = await until((s) => s.packed, 'packed');
  await g.wait(250);
  await shot('1-packed');

  // pick something to aim at: persistent targets (cans, icicles) are safest in slow headless,
  // pop-ups (kids/crows/snowman) only when they will stay up long enough
  const pick = (s, n) => {
    const ts = s.targets;
    const popper = ts.find((t) => ['kid', 'crow', 'snowman'].includes(t.kind) && (t.timeLeft < 0 || t.timeLeft > 1800));
    if (popper && n % 2 === 0) return popper;
    return ts.find((t) => t.kind === 'can') ?? ts.find((t) => t.kind === 'icicle') ?? popper ?? null;
  };

  // 2. THROW the whole round
  let n = 0;
  const kinds = {};
  while ((s = await info()).throws < 20) {
    const t = pick(s, n);
    // a couple of deliberate misses onto the snow so splats are covered too
    const [ax, ay] = t && n !== 3 && n !== 11 ? [t.x, t.y] : [260 + (n * 97) % 200, s.hand.y - 70];
    const path = await g.eval(([x, y]) => window.__snowball.pullFor(x, y), [ax, ay]);
    const before = s.throws;
    if (n === 1) {
      // hold the pull to photograph the dotted arc preview
      const [fx, fy] = await toPx(...path.from), [tx, ty] = await toPx(...path.to);
      await g.page.mouse.move(fx, fy); await g.page.mouse.down();
      for (let k = 1; k <= 10; k++) { await g.page.mouse.move(fx + (tx - fx) * k / 10, fy + (ty - fy) * k / 10); await g.wait(16); }
      await g.wait(200);
      await shot('2-aim');
      await g.page.mouse.up();
    } else {
      await g.drag([path.from, [(path.from[0] + path.to[0]) / 2, (path.from[1] + path.to[1]) / 2], path.to], 16, 4);
    }
    s = await until((s) => s.throws > before, `throw ${n}`, 20000);
    if (n === 2) { await g.wait(150); await shot('3-flight'); }
    const hitsBefore = s.hits;
    s = await until((s) => s.flying === 0, `landing ${n}`, 60000);
    if (s.hits > hitsBefore && t) kinds[t.kind] = (kinds[t.kind] ?? 0) + 1;
    if (n === 4 || n === 9) { await g.wait(120); await shot(`4-landed-${n}`); }
    if (process.env.DBG) console.log(n, t?.id ?? 'miss', '→ hits', s.hits);
    n++;
    if (s.throws < 20 && !s.packed) { /* the next press packs a new ball automatically */ }
  }
  console.log('hits by kind:', JSON.stringify(kinds));

  // 3. END — cheer, tally, result card
  s = await until((s) => s.state === 'done', 'round end', 120000);
  console.log(`round: ${s.hits}/${s.throws} hits`);
  // wait for the result card's Continue button (stars animate in on the slow headless clock)
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:snowball').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 60000 });
  await g.wait(9000);
  await shot('5-result');

  const H = s.H;
  // Continue → back to the mode picker (replay / other modes); ← on the picker → hub
  await g.tap(360, H / 2 + 190);
  s = await until((s) => s.ui.normal && s.state !== 'done', 'mode picker after the round', 90000);
  await g.eval(() => window.__game.scene.getScene('chore:snowball').exitToHub());
  await g.waitForScene('hub', 90000);
  const save = await g.save();
  assert.equal(save.chores.snowball.timesDone, 1, 'timesDone');
  assert.ok(save.chores.snowball.bestStars >= 1, 'stars ≥ 1');
  assert.ok(save.stars >= 1, 'balance ≥ 1');
  assert.ok(save.chores.snowball.state?.hits >= 3, `some hits (got ${save.chores.snowball.state?.hits})`);
  await g.wait(6000);
  await shot('6-hub');
  await g.page.close();
  console.log('✓ snowball: completed, hits =', save.chores.snowball.state.hits, 'stars =', save.chores.snowball.bestStars);

  // ───────────── modes (fast param): Levels → level 1, Endless ─────────────
  const modePage = async (name) => {
    const p = await h.open('chore:snowball', { time, lang, sbFast: '1' });
    const inf = () => p.eval(() => window.__snowball.info());
    const wait = async (pred, what, timeout = 60000) => {
      const t0 = Date.now();
      for (;;) {
        const v = await inf();
        if (pred(v)) return v;
        if (Date.now() - t0 > timeout) throw new Error(`${name}: timeout waiting for ${what}: ${JSON.stringify({ ...v, targets: v.targets.length })}`);
        await p.wait(100);
      }
    };
    /** one throw at (x, y); resolves when every ball of it has landed */
    const throwAt = async (x, y) => {
      const before = (await inf()).throws;
      const path = await p.eval(([a, b]) => window.__snowball.pullFor(a, b), [x, y]);
      await p.drag([path.from, [(path.from[0] + path.to[0]) / 2, (path.from[1] + path.to[1]) / 2], path.to], 16, 4);
      await wait((v) => v.throws > before || v.state !== 'play', 'throw', 20000);
      return wait((v) => v.flying === 0, 'landing');
    };
    return { p, inf, wait, throwAt };
  };

  {
    const { p, wait, throwAt } = await modePage('levels');
    let v = await wait((v) => v.ui.levels, 'picker');
    await p.tap(v.ui.levels.x, v.ui.levels.y);
    v = await wait((v) => v.ui.lv1, 'level grid');
    await p.wait(600);
    await p.shot(`snowball${tag}-7-levels`);
    await p.tap(v.ui.lv1.x, v.ui.lv1.y);
    v = await wait((v) => v.mode === 'levels' && v.level?.idx === 0, 'level 1 intro');
    v = await wait((v) => v.state === 'play', 'level 1 start');
    console.log('level 1 goal:', v.level.need, 'cans, time', v.level.timeLeft);
    for (let n = 0; n < 12 && v.state === 'play'; n++) {
      const can = v.targets.find((t) => t.kind === 'can');
      if (!can) { await p.wait(300); v = await wait(() => true, ''); continue; }
      v = await throwAt(can.x, can.y);
    }
    v = await wait((v) => v.ui.again, 'level result');
    assert.equal(v.level.result, 'win', `level 1 won (got ${v.level.got}/${v.level.need})`);
    await p.wait(1800);
    await p.shot(`snowball${tag}-8-level-done`);
    const sv = await p.save();
    const flakes = sv.chores.snowball?.state?.sb?.lv?.normal?.[0] ?? 0;
    assert.ok(flakes >= 1, `level 1 snowflakes saved (got ${flakes})`);
    assert.ok(v.ui.next, 'next level offered');
    console.log('✓ levels: level 1 cleared with', flakes, 'snowflake(s), session quality', v.sessionQuality);
    // ← steps back: result → level grid → mode picker → (pays once) result card → hub; reopening shows the picker
    const back = () => p.eval(() => window.__game.scene.getScene('chore:snowball').exitToHub());
    await back();
    v = await wait((v) => v.ui.lv1 && !v.ui.again, 'level grid after ←');
    await back();
    v = await wait((v) => v.ui.normal && v.ui.levels, 'picker after ←');
    await back();
    await p.page.waitForFunction(() => window.__game.scene.getScene('chore:snowball').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 60000 });
    assert.equal((await p.save()).chores.snowball.timesDone, 1, 'levels session paid once on leaving');
    await back();
    await p.waitForScene('hub', 90000);
    await p.eval(() => window.__game.scene.getScene('hub').scene.start('chore:snowball'));
    v = await wait((v) => v.ui.normal && v.ui.levels && v.ui.endless, 'picker on reopening (not the last level)');
    console.log('✓ levels: ← steps back to grid → picker → hub; reopening shows the mode picker');
    await p.page.close();
  }

  {
    const { p, wait, throwAt } = await modePage('endless');
    let v = await wait((v) => v.ui.endless, 'picker');
    await p.tap(v.ui.endless.x, v.ui.endless.y);
    v = await wait((v) => v.mode === 'endless' && v.state === 'play', 'endless start');
    assert.equal(v.endless.hearts, 1, 'fast: one heart');
    // score a few hits (cans first, they stay put)
    for (let n = 0; n < 8 && v.endless.score < 30; n++) {
      const t = v.targets.find((t) => t.kind === 'can') ?? v.targets.find((t) => !t.friend && (t.timeLeft < 0 || t.timeLeft > 1800));
      if (!t) { await p.wait(300); v = await wait(() => true, ''); continue; }
      v = await throwAt(t.x, t.y);
    }
    assert.ok(v.endless.score > 0, 'endless scored');
    await p.shot(`snowball${tag}-9-endless`);
    // two misses into the near snow → miss streak → last heart → game over
    for (let n = 0; n < 4 && v.state === 'play'; n++) v = await throwAt(240 + n * 60, v.hand.y - 70);
    v = await wait((v) => v.ui.done, 'game over card');
    await p.wait(1500);
    await p.shot(`snowball${tag}-10-gameover`);
    let sv = await p.save();
    const best = sv.chores.snowball?.state?.sb?.best?.normal ?? 0;
    assert.equal(best, v.endless.score, 'best score saved');
    // «Готово» → the mode picker; ← there → the session pays through the normal daily rules (core result card)
    await p.tap(v.ui.done.x, v.ui.done.y);
    v = await wait((v) => v.ui.normal && v.ui.endless, 'picker after «Готово»');
    await p.eval(() => window.__game.scene.getScene('chore:snowball').exitToHub());
    await p.page.waitForFunction(() => window.__game.scene.getScene('chore:snowball').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 60000 });
    sv = await p.save();
    assert.equal(sv.chores.snowball.timesDone, 1, 'endless session completed once');
    assert.ok(sv.chores.snowball.bestStars >= 1, 'endless paid ≥ 1 star');
    console.log('✓ endless: score', best, 'saved as best, stars', sv.chores.snowball.bestStars);
  }
} finally {
  await h.close();
}
