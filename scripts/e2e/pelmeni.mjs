// Scripted play-through of the pelmeni chore. Run: node scripts/e2e/pelmeni.mjs [--lang en] [--time 22:00] [--runs 3]
// Run 1: classic pelmeni. Run 2 (timesDone 1): lucky coin. Run 3 (timesDone 2): choose cherry vareniki.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const runs = Number(arg('runs', '3'));

const h = await startHarness();
try {
  let g;
  for (let run = 1; run <= runs; run++) {
    g = await h.open('chore:pelmeni', { time, lang, reset: run === 1 ? '1' : '0' });
    const info = () => g.eval(() => window.__pelmeni());
    const until = async (pred, what, timeout = 40000) => {
      const t0 = Date.now();
      for (;;) {
        const s = await info();
        if (pred(s)) return s;
        if (Date.now() - t0 > timeout) throw new Error(`run ${run}: timeout waiting for ${what}: ${JSON.stringify(s)}`);
        await g.wait(120);
      }
    };
    const shot = (name) => g.shot(`pelmeni-r${run}-${name}`);

    // 0. choose (3rd run on)
    let s = await info();
    if (run >= 3) {
      s = await until((s) => s.step === 0 && s.cards, 'cards');
      await g.wait(900);
      await shot('0-choose');
      const card = s.cards.find((c) => c.kind === 'vareniki');
      await g.tap(card.x, card.y);
    }
    // 1. knead
    s = await until((s) => s.step === 1 && s.bowlX, 'knead');
    if (run === 2) { await g.wait(400); await shot('0-new-lucky'); }
    await g.circle(s.bowlX, s.bowlY, 90, 1);
    await shot('1-knead');
    while ((await info()).step === 1) await g.circle(s.bowlX, s.bowlY, 90, 1);

    // 2. roll
    s = await until((s) => s.step === 2 && s.boardX && !s.busy, 'roll');
    let first = true;
    while ((await info()).step === 2) {
      const pts = [];
      for (let k = 0; k < 6; k++) pts.push([s.boardX + (k % 3 - 1) * 30, k % 2 ? s.bottom : s.top]);
      await g.drag(pts, 16, 6);
      if (first) { first = false; await shot('2-roll'); }
    }

    // 3. cut circles
    s = await until((s) => s.step === 3 && s.spots && !s.busy, 'cut');
    while ((s = await info()).step === 3 && s.cut < 6) {
      if (!s.spots?.length) { await g.wait(150); continue; }
      const before = s.cut;
      await g.tap(s.spots[0].x, s.spots[0].y);
      await until((q) => q.step !== 3 || q.cut > before, 'cut ' + before, 8000);
      if (before === 3) { await g.wait(200); await shot('3-cut'); }
    }

    // 4. filling
    s = await until((s) => s.step === 4 && s.circles && !s.busy, 'fill');
    for (const c of s.circles) await g.tap(c.x, c.y);
    await g.wait(300);
    await shot('4-fill');
    if (run >= 2) {
      s = await until((s) => s.step === 4 && s.sub === 'coin' && s.coinX, 'coin');
      await g.wait(700);
      await shot('4-coin');
      const t = s.circles[4];
      await g.drag([[s.coinX, s.coinY], [(s.coinX + t.x) / 2, t.y + 40], [t.x, t.y + 30]], 16, 8);
    }

    // 5. fold & pinch
    s = await until((s) => s.step === 5 && s.dumplings, 'fold');
    for (let i = 0; i < 6; i++) {
      s = await info();
      const d = s.dumplings[i];
      await g.drag([[d.x - 50, d.y + 5], [d.x + 50, d.y - 5]], 16, 6);
      await g.wait(450);
      if (i === 2) await shot('5-fold');
      await g.tap(d.x, d.y);
      await g.wait(150);
    }
    await shot('5-pinched');

    // 6. boil
    s = await until((s) => s.step === 6 && s.sub === 'drop' && s.row?.length === 6 && !s.busy, 'drop', 40000);
    await shot('6-pot');
    for (let i = 0; i < 6; i++) {
      s = await info();
      const r = s.row[0];
      await g.drag([[r.x, r.y], [(r.x + s.potX) / 2, s.potY - 40], [s.potX, s.potY + 30]], 16, 8);
      await until((q) => (q.row?.length ?? 0) < s.row.length || q.sub !== 'drop', 'dropped ' + i, 8000);
      if (i === 2) await shot('6-drop');
    }
    s = await until((s) => s.sub === 'stir', 'stir');
    await g.circle(s.stirX, s.stirY, s.stirR, 1);
    while ((await info()).sub === 'stir') await g.circle(s.stirX, s.stirY, s.stirR, 1);
    s = await until((s) => s.sub === 'scoop', 'scoop', 40000);
    await g.wait(600);
    await shot('6-float');
    for (let i = 0; i < 6; i++) {
      s = await until((s) => s.pot?.some((p) => p.floating && !p.scooped) || s.sub !== 'scoop', 'floating', 20000);
      if (s.sub !== 'scoop') break;
      const p = s.pot.find((p) => p.floating && !p.scooped);
      await g.tap(p.x, p.y);
      await g.wait(800);
      if (i === 3) await shot('6-scoop');
    }
    s = await until((s) => s.sub === 'cream' && s.jarX, 'cream');
    await g.wait(600);
    await g.tap(s.jarX, s.jarY);
    s = await until((s) => (s.sub === 'dill' || s.sub === 'sugar') && s.srcX, 'dill/sugar');
    await g.wait(600);
    await g.tap(s.srcX, s.srcY);
    if (run >= 2) {
      s = await until((s) => s.sub === 'find' && s.plate, 'find');
      await g.wait(400);
      for (const p of s.plate) {
        if ((await info()).step === 7) break;
        await g.tap(p.x, p.y);
        await g.wait(500);
      }
    }
    s = await until((s) => s.step === 7, 'done');
    await g.wait(900);
    await shot('7-served');
    await g.wait(3000);
    await shot('8-result');
    console.log(`run ${run}:`, JSON.stringify({ kind: s.kind, lucky: s.lucky, quality: s.quality }));

    const H = await g.eval(() => window.__game.scale.height);
    await g.tap(360, H / 2 + 190);
    await g.waitForScene('hub');
    const save = await g.save();
    assert.equal(save.chores.pelmeni.timesDone, run);
    assert.ok(save.stars >= 1);
    assert.ok(save.chores.pelmeni.state?.servedOn, 'servedOn saved');
    if (run >= 2) assert.equal(save.chores.pelmeni.state.lucky, true, 'lucky coin found');
    if (run >= 3) assert.equal(save.chores.pelmeni.state.kind, 'vareniki');
    await g.wait(1500);
    await shot('9-hub');
    console.log(`✓ pelmeni run ${run}: timesDone=${save.chores.pelmeni.timesDone}, stars=${save.stars}`);
    if (run < runs) await g.page.close();
  }
} finally {
  await h.close();
}
