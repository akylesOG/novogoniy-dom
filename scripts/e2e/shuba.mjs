// Scripted play-through of the shuba chore (herring under a fur coat). Run: node scripts/e2e/shuba.mjs [--time 17:00] [--lang en] [--var ruby|apple|tree]
// Recipe card → grates 4–5 items (one slip towards the sharp edge), chops 2, stacks and spreads 10 layers (one wrong pick),
// smooths, decorates, cuts, reads the cross-section + Grandma's verdict, returns to hub.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const time = arg('time', '17:00');
const lang = arg('lang', 'ru');
const shubaVar = arg('var', 'ruby');
const GRATE = shubaVar === 'apple' ? ['potato', 'carrot', 'egg', 'apple', 'beet'] : ['potato', 'carrot', 'egg', 'beet'];

const h = await startHarness();
try {
  const g = await h.open('chore:shuba', { time, lang, shubaVar, shubaFast: '1' });
  // Other agents edit files in parallel → Vite HMR would full-reload the page mid-run. Mute the HMR socket and reload once.
  await g.page.addInitScript(() => {
    const WS = window.WebSocket;
    const Fake = function (url, proto) {
      if (String(proto ?? '').includes('vite')) return { addEventListener() {}, removeEventListener() {}, send() {}, close() {}, readyState: 0 };
      return new WS(url, proto);
    };
    Fake.prototype = WS.prototype;
    Object.assign(Fake, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
    window.WebSocket = Fake;
  });
  await g.page.reload();
  await g.page.waitForFunction(() => window.__sceneReady === 'chore:shuba', null, { timeout: 20000 });
  await g.wait(500);
  const info = () => g.eval(() => window.__shubaInfo());
  const step = () => g.eval(() => window.__shubaStep);
  /** Repeat `act` until `done()` is true (polling state, not fixed sleeps). */
  async function until(done, act, label, ms = 180000) {
    const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < ms; i++) {
      if (await done()) return;
      if (act) await act(i);
      else await g.wait(150);
    }
    throw new Error(`timeout: ${label} (step=${await step()})`);
  }

  // 0. RECIPE CARD
  await g.wait(1200);
  await g.shot('shuba-0-recipe');
  await until(async () => (await step()) !== 'recipe', async () => { const { start } = await info(); await g.tap(start.x, start.y); await g.wait(900); }, 'recipe card');

  // 1. GRATE
  for (const id of GRATE) {
    await until(async () => (await step()) === `grate:${id}`, null, `grate:${id} start`);
    await g.wait(700); // the vegetable hops onto the grater
    const { grater } = await info();
    let n = 0;
    if (id === 'potato') { // slip off the side of the grater → a gentle "careful, fingers!"
      await until(async () => (await info()).fingers === 1, async () => { await g.drag([[grater.x, grater.y], [grater.x + 150, grater.y + 10]], 16, 6); }, 'finger warning');
      await g.shot('shuba-1-fingers');
    }
    await until(async () => (await step()) !== `grate:${id}`, async () => {
      await g.drag([[grater.x - 10, grater.y - 90], [grater.x - 10, grater.y + 90], [grater.x - 10, grater.y - 90]], 16, 6);
      if (++n === 1) await g.shot(`shuba-1-grate-${id}`);
    }, `grate:${id}`);
  }

  // 2. CHOP
  for (const id of ['herring', 'onion']) {
    await until(async () => (await step()) === `chop:${id}`, null, `chop:${id} start`);
    await g.wait(500);
    const { board } = await info();
    let n = 0;
    await until(async () => (await step()) !== `chop:${id}`, async () => {
      await g.tap(board.x - 20, board.y);
      await g.wait(120);
      if (++n === 3) await g.shot(`shuba-2-chop-${id}`);
    }, `chop:${id}`);
  }

  // 3. LAYERS
  await until(async () => (await step()) === 'layers', null, 'layers start');
  await g.wait(3000); // bowls settle, drags become enabled
  await g.shot('shuba-3-layers-start');
  let I = await info();
  const dragTo = async (from, to) => g.drag([[from.x, from.y], [from.x + (to.x - from.x) * 0.5, from.y + (to.y - from.y) * 0.5 - 30], [to.x, to.y]], 16, 8);
  const dishTarget = (i) => ({ x: i.dish.x, y: i.dish.topY + 60 });

  // deliberate wrong pick: potato before herring
  await until(async () => (await info()).wrong === 1, async () => { await dragTo((await info()).bowls.potato, dishTarget(I)); await g.wait(500); }, 'wrong pick registered');
  await g.wait(150);
  await g.shot('shuba-3-wrong-pick');
  await g.wait(900);

  const total = shubaVar === 'apple' ? 11 : 10;
  for (let k = 0; k < total; k++) {
    await until(async () => { const i = await info(); return i.layer === k && !i.busy; }, null, `layer ${k} ready`);
    await g.wait(500);
    I = await info();
    const id = I.want;
    if (id === 'mayo') {
      const fy = (y) => y + 50; // finger is 50 below the nozzle (bottle lifted 130, nozzle 80 under its center)
      await until(async () => (await info()).layer !== k || (await info()).busy, async () => {
        const i = await info(), b = i.bottle, d = i.dish;
        const zig = [[b.x, b.y]];
        for (let j = 0; j <= 6; j++) zig.push([d.x + (j % 2 ? 1 : -1) * d.rx * 0.85, fy(d.topY - d.ry * 0.7 + (d.ry * 1.4 * j) / 6)]);
        zig.push([d.x, fy(d.topY)]);
        await g.drag(zig, 16, 8);
        await g.wait(500);
      }, `mayo ${k}`);
    } else {
      await until(async () => (await info()).busy, async () => { const i = await info(); await dragTo(i.bowls[id], dishTarget(i)); await g.wait(500); }, `drop ${id}`);
      // spread the heap evenly: strokes to both sides until the meter says so
      await until(async () => (await info()).sub === 'spread', null, `spread ${id}`);
      await g.wait(400);
      if (k === 0) await g.shot('shuba-3-spread-start');
      let n = 0;
      await until(async () => (await info()).sub !== 'spread', async () => {
        const d = (await info()).dish, y = d.topY;
        await g.drag([[d.x, y], [d.x + d.rx * 0.95, y + 4], [d.x - d.rx * 0.95, y - 4], [d.x, y]], 16, 6);
        if (k === 2 && ++n === 1) await g.shot('shuba-3-spread');
      }, `even ${id}`);
    }
    await until(async () => (await info()).layer > k, null, `layer ${k} (${id})`);
    if (k === 5) await g.shot('shuba-3-layers-6');
  }
  await g.shot('shuba-3-layers-done');

  // 4. FINISH: smooth
  await until(async () => (await step()) === 'smooth' && (await info()).dish.s > 1.35, null, 'smooth start');
  await g.wait(400);
  I = await info();
  let n = 0;
  await until(async () => (await step()) !== 'smooth', async () => {
    const d = (await info()).dish;
    await g.drag([[d.x - d.rx * 0.7, d.topY - 10], [d.x + d.rx * 0.7, d.topY], [d.x - d.rx * 0.6, d.topY + 15], [d.x + d.rx * 0.6, d.topY - 15]], 16, 8);
    if (++n === 1) await g.shot('shuba-4-smooth');
  }, 'smooth');

  // yolk sprinkles
  await until(async () => (await step()) === 'yolk', null, 'yolk start');
  await g.wait(600);
  I = await info();
  const sprinkle = async (kind) => {
  const spots = [[-0.4, -0.2], [0.35, -0.1], [0, 0.3], [-0.15, -0.5], [0.5, 0.35], [0.1, 0]];
  let s = 0;
  await until(async () => (await step()) !== kind, async () => {
    const [u, v] = spots[s++ % spots.length];
    await g.tap(I.dish.x + u * I.dish.rx, I.dish.topY + v * I.dish.ry);
    await g.wait(150);
  }, kind);
  };
  await sprinkle('yolk');

  // dill sprigs
  await until(async () => (await step()) === 'dill', null, 'dill start');
  await g.wait(900);
  I = await info();
  const targets = [[-0.45, -0.1], [0.4, 0.05], [0.0, 0.3]];
  for (let k = 0; k < 3; k++) {
    await dragTo((await info()).dill[k], { x: I.dish.x + targets[k][0] * I.dish.rx, y: I.dish.topY + targets[k][1] * I.dish.ry + 40 });
    await g.wait(400);
  }
  if (shubaVar === 'ruby') { await until(async () => (await step()) === 'ruby', null, 'ruby start'); await g.wait(600); await sprinkle('ruby'); }

  // mayo snowflake: 3 strokes through the center
  await until(async () => (await step()) === 'snow', null, 'snow start');
  await g.wait(500);
  I = await info();
  for (let k = 0; k < 9 && (await step()) === 'snow'; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 2;
    const dx = Math.cos(a) * I.dish.rx * 0.55, dy = Math.sin(a) * I.dish.ry * 0.8;
    await g.drag([[I.dish.x - dx, I.dish.topY - dy], [I.dish.x, I.dish.topY], [I.dish.x + dx, I.dish.topY + dy]], 16, 8);
    await g.wait(300);
    if (k === 1) await g.shot('shuba-4-top');
  }

  // 5. CUT & REVEAL
  await until(async () => (await step()) === 'cut', null, 'cut start');
  await g.wait(700);
  I = await info();
  await g.shot('shuba-5-knife');
  await until(async () => (await step()) !== 'cut', async () => {
    const k = (await info()).knife;
    await g.drag([[k.x, k.y - 20], [k.x, k.y + 200], [k.x, k.y + 400]], 16, 5);
  }, 'cut');
  await until(async () => (await step()) === 'done', null, 'verdict');
  await g.wait(400);
  await g.shot('shuba-5-reveal');
  I = await info();
  console.log('result', JSON.stringify({ evens: I.evens, mayoCov: I.mayoCov, wrong: I.wrong, mistakes: I.mistakes, fingers: I.fingers, verdict: I.verdict }));
  assert.equal(I.mistakes, 0);

  // result card → Continue
  await g.wait(6500);
  await g.shot('shuba-6-result');
  const H = await g.eval(() => window.__game.scale.height);
  await g.tap(360, H / 2 + 190);
  await g.waitForScene('hub');
  const save = await g.save();
  assert.equal(save.chores.shuba.timesDone, 1);
  assert.ok(save.chores.shuba.bestStars >= 1);
  assert.ok(save.stars >= 1);
  await g.wait(1500);
  await g.shot('shuba-7-hub');
  console.log('✓ shuba: completed, stars =', save.stars, 'state =', JSON.stringify(save.chores.shuba.state));
} finally {
  await h.close();
}
