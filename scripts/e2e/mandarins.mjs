// Scripted play-through of the mandarins chore. Run: node scripts/e2e/mandarins.mjs
// (`-- replay` / `-- first` runs only one part)
//  1) a full first visit (ru, lucky leaves, pattern card) to the result card and the hub
//  2) a replay (en, 5th visit, fast): a torn peel, new fruit, free plate, wrong guess
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const only = process.argv.find((a) => a === 'replay' || a === 'first');
const h = await startHarness();

async function play(g, { tag, card, tearFirst = false, wrongFirst = false }) {
  const info = () => g.eval(() => JSON.parse(JSON.stringify(window.__mandarins)));
  const waitStep = async (s, timeout = 240000) => { await g.page.waitForFunction((k) => window.__mandarinsStep === k, s, { timeout }); await g.wait(150); };
  const shot = (n) => g.shot(`mandarins-${tag}-${n}`);
  const arc = async (d, from, rad, ms, step = 0.24) => {
    const pts = [];
    for (let a = 0; a <= rad; a += step) pts.push([d.work.x + Math.cos(from + a) * 95, d.work.y + Math.sin(from + a) * 95]);
    await g.drag(pts, ms, 1);
  };

  await waitStep('bag');
  await shot('1-bag');
  let d = await info();
  await g.tap(d.bag.x, d.bag.y);

  for (let i = 0; i < 2; i++) {
    await waitStep('peel');
    d = await info();
    if (d.leaf) { await shot('2-leaf'); await g.tap(d.leaf.x, d.leaf.y); assert.ok((await info()).leafBonus, 'leaf picked'); }
    if (tearFirst && i === 0) {
      await arc(d, Math.PI, 1.5, 60);
      // Scribble wildly near the cut. Sent straight to the scene's input: on a slow CI machine the browser merges
      // real mouse moves into one per frame, which would hide the speed.
      for (let k = 0; k < 6 && !(await info()).peel?.tears; k++) {
        await g.eval(() => {
          const sc = window.__game.scene.getScene('chore:mandarins'), q = JSON.parse(JSON.stringify(window.__mandarins));
          const P = (o) => ({ x: q.work.x + Math.cos(q.peel.angle + o) * 95, y: q.work.y + Math.sin(q.peel.angle + o) * 95, isDown: true });
          sc.input.emit('pointerdown', P(-0.6));
          for (let j = 0; j < 60; j++) sc.input.emit('pointermove', P(j % 2 ? -0.6 : 0));
        });
        await g.wait(700);
      }
      await g.eval(() => window.__game.scene.getScene('chore:mandarins').input.emit('pointerup', {}));
      assert.ok((await info()).peel?.tears >= 1, 'jerky peeling tears');
    }
    for (let n = 0; n < 40 && (d = await info()).step === 'peel'; n++) {
      if (n === 2) await shot(`3-peel${i}`);
      await arc(d, d.peel.angle, 3.4, 66);
    }
    await g.wait(500);
    await shot(`4-spiral${i}`);
    await waitStep('segs');
    for (let n = 0; n < 24 && (d = await info()).wedges.length; n++) {
      const a = d.wedges[0], c = Math.cos(a), s = Math.sin(a), { x, y } = d.work;
      await g.drag([[x + c * 80, y + s * 80], [x + c * 190, y + s * 190]], 16, 6);
      if (n === 4) await shot(`5-segs${i}`);
    }
    await g.wait(700);
    for (let n = 0; n < 600 && (d = await info()).step === 'segs'; n++) {
      if (d.threads[0]) await g.tap(d.threads[0].x, d.threads[0].y); else await g.wait(200);
    }
  }

  await waitStep('cards');
  await shot('6-cards');
  d = await info();
  const c = d.cards.find((q) => q.id === card);
  await g.tap(c.x, c.y);
  await waitStep(card === 'free' ? 'free' : 'arrange');
  await shot('7-plate');
  if (card === 'free') {
    for (let k = 0; k < 8; k++) {
      d = await info();
      const t = d.tray[k % 2 ? d.tray.length - 1 : 0], a = (k / 8) * Math.PI * 2;
      await g.drag([[t.x, t.y], [d.dish.x + Math.cos(a) * 105, d.dish.y + Math.sin(a) * 105 + d.lift]], 16, 10);
      await g.wait(250);
    }
    d = await info();
    assert.ok(d.placed >= 5 && d.done, 'free plate has a Done button');
    await shot('8-plate');
    await g.tap(d.done.x, d.done.y);
  } else {
    for (let k = 0; k < 24; k++) {
      d = await info();
      if (d.step !== 'arrange') break;
      const gh = d.ghosts.find((q) => !q.taken);
      if (!gh) break;
      const t = d.tray[k % 2 ? d.tray.length - 1 : 0];
      await g.drag([[t.x, t.y], [gh.x + 4, gh.y + d.lift]], 16, 10);
      await g.wait(200);
    }
  }
  await g.wait(1200);
  await shot('9-plate-done');

  await waitStep('taste');
  for (let n = 0; n < 900; n++) {
    d = await info();
    if (d.step === 'radiator') break;
    if (d.step !== 'taste') { await g.wait(200); continue; }
    if (n === 0) {
      await g.tap(d.more.x, d.more.y); await g.wait(500);
      d = await info(); assert.equal(d.clues, 2);
      await g.tap(d.more.x, d.more.y); await g.wait(500);
      await shot('10-taste');
      if (wrongFirst) { const w = d.answers.find((a) => a.id !== d.truth); await g.tap(w.x, w.y); await g.wait(300); }
    }
    const a = d.answers.find((q) => q.id === d.truth);
    await g.tap(a.x, a.y);
    if (n === 0) { await g.wait(700); await shot('11-guess'); }
  }

  await waitStep('radiator');
  await shot('12-radiator');
  d = await info();
  await g.drag([[d.pile.x, d.pile.y], [d.pile.x - 200, d.pile.y - 50], [d.radiator.x, d.radiator.y + 30]], 16, 10);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:mandarins').children.list.some((o) => o.type === 'Container' && o.list.some((q) => q.texture?.key === 'mandarins.cat.sneeze')), null, { timeout: 60000, polling: 50 });
  await g.wait(350);
  await shot('13-sneeze');
  await waitStep('done');
  await g.wait(3000);
  await shot('14-result');
  return info();
}

try {
  let g;
  if (only !== 'replay') {
  g = await h.open('chore:mandarins', { time: '22:00', lang: 'ru', mandSeed: 'e2e', mandLeaf: '1', look: '0' });
  const a = await play(g, { tag: 'a', card: 'star' });
  const H = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 30 && !(await g.eval(() => window.__sceneReady === 'hub')); i++) { await g.tap(360, H / 2 + 190); await g.wait(1500); }
  await g.waitForScene('hub', 30000);
  const save = await g.save(), rec = save.chores.mandarins;
  assert.equal(rec.timesDone, 1);
  assert.equal(rec.bestStars, 3);
  assert.deepEqual([rec.state.spirals, rec.state.leaves, rec.state.nose, rec.state.plates.star, rec.state.leaf], [2, 1, 4, 1, true]);
  console.log('✓ first visit: stars', save.stars, 'quality', a.quality.toFixed(2), JSON.stringify(rec.state));
  await g.page.close();
  }

  if (only !== 'first') {
  g = await h.open('chore:mandarins', { time: '15:00', lang: 'en', mandSeed: 'replay', mandLeaf: '0', mandDone: '4', mandFast: '1', look: '0' });
  const b = await play(g, { tag: 'b', card: 'free', tearFirst: true, wrongFirst: true });
  assert.equal(b.fruits[1], 'blood');
  assert.ok(b.tears[0] >= 1);
  assert.equal(b.noseHits, 1);
  console.log('✓ replay: quality', b.quality.toFixed(2), 'tears', b.tears, 'fruits', b.fruits);
  }
} finally {
  await h.close();
}
