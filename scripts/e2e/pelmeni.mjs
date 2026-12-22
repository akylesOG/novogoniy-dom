// Scripted play-through of the pelmeni chore. Run: node scripts/e2e/pelmeni.mjs [--lang en] [--time 22:00] [--runs 3]
// Run 1: meat, ring + half-moon lessons, dough made too sticky and fixed. Run 2: potato, ushki. Run 3: cherry vareniki.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const runs = Number(arg('runs', '3'));

const h = await startHarness();
try {
  for (let run = 1; run <= runs; run++) {
    const g = await h.open('chore:pelmeni', { time, lang, pelFast: '1', reset: run === 1 ? '1' : '0' });
    // The software renderer manages only a few fps, so the game logic runs in real time and draws only for screenshots,
    // and finger paths are played inside the page (page.mouse waits for a frame per move).
    await g.eval(() => {
      const game = window.__game, sm = game.scene, draw = sm.render;
      game.loop.smoothStep = false;
      window.__draw = (on) => { sm.render = on ? draw : () => {}; };
      window.__draw(false);
      const c = game.canvas, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const fire = (type, x, y) => {
        const b = c.getBoundingClientRect(), k = b.width / game.scale.width;
        c.dispatchEvent(new MouseEvent(type, { clientX: b.left + x * k, clientY: b.top + y * k, button: 0, buttons: type === 'mouseup' ? 0 : 1, bubbles: true, cancelable: true }));
      };
      window.__finger = async (pts, stepMs, steps, holdMs = 0) => {
        fire('mousemove', ...pts[0]); fire('mousedown', ...pts[0]);
        await sleep(30 + holdMs);
        for (let i = 1; i < pts.length; i++) for (let j = 1; j <= steps; j++) {
          fire('mousemove', pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * j) / steps, pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * j) / steps);
          await sleep(stepMs);
        }
        fire('mouseup', ...pts.at(-1));
        await sleep(50);
      };
      window.__press = (x, y, on) => fire(on ? 'mousedown' : 'mouseup', x, y);
    });
    g.drag = (pts, stepMs = 12, steps = 8) => g.eval(([p, m, n]) => window.__finger(p, m, n), [pts, stepMs, steps]);
    g.tap = (x, y) => g.drag([[x, y]]);
    g.circle = (cx, cy, r, turns = 1) => g.drag(Array.from({ length: Math.round(turns * 24) + 1 }, (_, i) => [cx + Math.cos((i / 12) * Math.PI) * r, cy + Math.sin((i / 12) * Math.PI) * r]), 8, 2);
    const info = () => g.eval(() => window.__pelmeni());
    const until = async (pred, what, timeout = 60000) => {
      const t0 = Date.now();
      for (;;) {
        const s = await info();
        if (pred(s)) return s;
        if (Date.now() - t0 > timeout) throw new Error(`run ${run}: timeout waiting for ${what}: ${JSON.stringify(s)}`);
        await g.wait(80);
      }
    };
    const shot = async (name) => {
      await g.eval(() => window.__draw(true));
      await g.eval(() => new Promise((r) => { let n = 0; const f = () => (++n > 2 ? r() : requestAnimationFrame(f)); f(); }));
      await g.shot(`pelmeni-r${run}-${name}`);
      await g.eval(() => window.__draw(false));
    };
    const pour = async (p, pred, what) => { // hold until the predicate is true
      await g.eval(([x, y]) => window.__press(x, y, true), [p.x, p.y]);
      await until(pred, what, 25000);
      await g.eval(([x, y]) => window.__press(x, y, false), [p.x, p.y]);
      await g.wait(400);
    };
    const pts = (path) => path.filter((_, i) => i % 2 === 0 || i === path.length - 1).map((p) => [p.x, p.y]);
    let s;

    // 0. filling
    if (run >= 2) {
      s = await until((s) => s.step === 0 && s.cards, 'cards');
      await g.wait(900);
      await shot('0-choose');
      const card = s.cards.find((c) => c.f === (run === 2 ? 'potato' : 'cherry'));
      await g.tap(card.x, card.y);
    }
    // 1. dough
    s = await until((s) => s.step === 1 && s.bowlX, 'dough');
    await g.wait(700);
    await pour(s.flour, (q) => q.F >= 0.8, 'flour');
    await pour(s.water, (q) => q.moist >= (run === 1 ? 0.68 : 0.46), 'water');
    await shot('1-pour');
    if (run === 1) {
      for (let i = 0; i < 8 && !(await info()).stalled; i++) await g.circle(s.bowlX, s.bowlY, 100, 1);
      assert.ok((await info()).stalled, 'sticky dough stops the kneading');
      await shot('1-sticky');
      await pour(s.flour, (q) => q.moist < 0.57, 'fix');
    }
    for (let i = 0; i < 30 && (await info()).step === 1 && !(await info()).busy; i++) {
      const q = await info();
      if (q.stalled) await pour(q.moist > 0.5 ? s.flour : s.water, (r) => r.good, 'fix'); // slow frames may overshoot
      await g.circle(s.bowlX, s.bowlY, 100, 1);
    }

    // 2. roll: always go for the thickest cell
    s = await until((s) => s.step === 2 && s.th && !s.busy, 'roll');
    for (let i = 0; i < 120; i++) {
      s = await info();
      if (s.step !== 2 || s.busy) break;
      const k = s.th.indexOf(Math.max(...s.th));
      const x = s.boardX + ((k % s.cols) / (s.cols - 1) - 0.5) * 1.5 * s.rx, y = s.boardY + (Math.floor(k / s.cols) / (s.rows - 1) - 0.5) * 1.3 * s.ry;
      await g.drag([[x, y - 60], [x, y + 60], [x, y - 60], [x, y + 60]], 8, 5);
      if (i === 10) await shot('2-roll');
    }
    // 3. cut
    s = await until((s) => s.step === 3 && s.spots && !s.busy, 'cut');
    for (let i = 0; i < 20 && (s = await info()).step === 3 && s.cut < 6; i++) {
      await g.tap(s.spots[0].x, s.spots[0].y);
      await g.wait(650);
      if (i === 3) await shot('3-cut');
    }
    // 4. season, taste, mix, fill, hide
    s = await until((s) => s.sub === 'season' && s.pots && !s.busy, 'season');
    if (run === 1) { // oversalt, taste, dilute
      for (let i = 0; i < s.need[1] + 1; i++) await g.tap(s.pots[1].x, s.pots[1].y);
      await g.wait(800);
      await g.tap(s.taste.x, s.taste.y); await g.wait(900);
      await shot('4-taste');
      await g.tap(s.bowlX, s.bowlY);
    }
    s = await info();
    for (let k = 0; k < 3; k++) for (let n = s.have[k]; n < s.need[k]; n++) await g.tap(s.pots[k].x, s.pots[k].y);
    await g.wait(900);
    await g.tap(s.taste.x, s.taste.y);
    await until((q) => q.sub === 'mix', 'mix');
    for (let i = 0; i < 6 && (await info()).sub === 'mix'; i++) await g.circle(s.bowlX, s.bowlY, 110, 1);
    s = await until((s) => s.sub === 'fill' && s.circles && !s.busy, 'fill');
    for (const c of s.circles) await g.tap(c.x, c.y);
    s = await until((s) => s.sub === 'hide' && s.items, 'hide');
    await g.wait(800);
    await shot('4-hide');
    const hide = run === 1 ? ['coin'] : run === 2 ? ['pepper'] : ['coin', 'wish', 'pepper'];
    for (const [i, k] of hide.entries()) {
      const it = s.items.find((q) => q.k === k), c = s.circles[i * 2];
      await g.drag([[it.x, it.y], [c.x, c.y + 30]], 16, 10);
      await until((q) => q.hidden === i + 1 || q.step === 5, `hidden ${k}`, 5000);
    }
    s = await info();
    if (s.done && s.sub === 'hide' && hide.length < 3) await g.tap(s.done.x, s.done.y);

    // 5. lessons, free shaping, speed round
    await until((s) => s.step === 5 && s.path && !s.busy, 'lesson');
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      s = await until((s) => s.sub === 'speed' || (s.path && !s.busy), 'shaping');
      if (s.sub === 'speed') break;
      const tag = `${s.mode}-${s.shape}`;
      if (s.mode === 'free' && !seen.has('chip')) { // switch shape once
        seen.add('chip'); await g.wait(400);
        const c = s.chips.at(-1); await g.tap(c.x, c.y); await g.wait(150); await shot('5-free'); continue;
      }
      if (s.stroke === 1 && !seen.has(tag)) { seen.add(tag); await g.wait(250); await shot(`5-${tag}`); }
      await g.drag(pts(s.path), 8, 3);
      await g.wait(60);
    }
    s = await until((s) => s.sub === 'speed' && s.path && !s.busy, 'speed');
    for (let i = 0; i < 60; i++) {
      s = await info();
      if (s.sub !== 'speed' || s.busy) break;
      await g.drag(pts(s.path), 4, 2);
      if (i === 4) await shot('5-speed');
    }
    assert.ok((await info()).bestCombo >= 1, 'speed round scored');

    // 6. salt, boil, stir, scoop
    s = await until((s) => s.sub === 'salt' && s.salt && !s.busy, 'salt');
    for (let i = 0; i < 3; i++) await g.tap(s.salt.x, s.salt.y);
    s = await until((s) => s.sub === 'drop', 'boiling');
    await g.wait(400);
    for (let i = 0; i < 8; i++) {
      const before = (s = await info()).row.length, r = s.row[0];
      if (i % 3 === 0) await g.drag([[r.x, r.y], [s.potX, s.potY + 30]], 10, 6); else await g.tap(r.x, r.y);
      await until((q) => q.row.length < before, 'dropped ' + i, 8000);
      if (i === 4) await shot('6-drop');
    }
    await g.circle(s.potX, s.potY, 90, 1);
    let shotDone = false;
    for (let i = 0; i < 80; i++) {
      s = await until((s) => s.step === 7 || s.busy || s.pot?.some((p) => p.st !== 'out'), 'scooping');
      if (s.step === 7 || s.busy) break;
      if (s.pot.some((p) => p.clump)) { await g.circle(s.potX, s.potY, 90, 1); continue; }
      const p = s.pot.find((p) => p.st === 'float');
      if (!p) { await g.circle(s.potX, s.potY, 90, 0.5); continue; }
      if (!shotDone && s.out >= 3) { shotDone = true; await shot('6-scoop'); }
      await g.tap(p.x, p.y); await g.wait(120);
    }
    // 7. serve, sprinkle, feed the family
    s = await until((s) => s.sub === 'top' && s.tops && !s.busy, 'top');
    const top = s.tops[run % 2];
    await g.drag([[top.x, top.y], [s.plate.x, s.plate.y + 40]], 14, 10);
    s = await until((s) => s.sub === 'sprinkle' && !s.busy, 'sprinkle');
    for (let i = 0; i < 12 && (await info()).sub === 'sprinkle' && !(await info()).busy; i++) {
      const { x, y, rx, ry } = s.plate;
      await g.drag([[x - rx * 0.7, y - ry * 0.4], [x + rx * 0.7, y - ry * 0.4], [x + rx * 0.7, y + ry * 0.4], [x - rx * 0.7, y + ry * 0.4]], 10, 8);
    }
    await until((s) => s.sub === 'eat' && s.left && !s.busy, 'eat');
    await shot('7-dinner');
    let foundShot = 0;
    for (let i = 0; i < 12; i++) {
      s = await until((s) => s.sub !== 'eat' || !s.busy || s.found.length > foundShot, 'eating');
      if (s.sub !== 'eat') break;
      if (s.found.length > foundShot) { foundShot = s.found.length; await g.wait(1100); await shot(`7-found-${s.found.at(-1)}`); await until((q) => q.sub !== 'eat' || !q.busy, 'reaction'); continue; }
      await g.tap(s.left[0].x, s.left[0].y);
    }
    s = await until((s) => s.quality, 'marks');
    await g.wait(2200);
    await shot('8-marks');
    const summary = { filling: s.filling, shapes: s.shapes, found: s.found, marks: s.marks, combo: s.bestCombo, quality: s.quality };
    await until((s) => s.step === 8, 'result');
    await g.wait(2600);
    await shot('9-result');
    console.log(`run ${run}:`, JSON.stringify(summary));

    const H = await g.eval(() => window.__game.scale.height);
    await g.tap(360, H / 2 + 190);
    await g.waitForScene('hub');
    const save = await g.save(), c = save.chores.pelmeni;
    assert.equal(c.timesDone, run);
    assert.ok(save.stars >= 1);
    assert.ok(c.state.servedOn, 'servedOn saved');
    assert.equal(c.state.lucky, true, 'surprise found');
    assert.equal(c.state.kind, run >= 3 ? 'vareniki' : 'pelmeni');
    assert.equal(summary.found.length, hide.length, 'every surprise found');
    assert.ok(c.state.learned.includes(run === 1 ? 'moon' : 'ushki'), 'lesson remembered');
    console.log(`✓ pelmeni run ${run}: timesDone=${c.timesDone}, stars=${save.stars}`);
    await g.page.close();
  }
} finally {
  await h.close();
}
