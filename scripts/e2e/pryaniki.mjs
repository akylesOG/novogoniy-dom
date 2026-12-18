// Scripted play-through of the gingerbread chore. Run: node scripts/e2e/pryaniki.mjs [--lang en] [--time 22:00] [--runs 3]
// Run 1: base cutters, white icing. Run 2 (timesDone 1): "Новое!" snowflake cutter. Run 3: bell cutter + coloured icing.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const runs = Number(arg('runs', '3'));
const PICK = { 1: ['star', 'horse', 'mitten'], 2: ['snowflake', 'fir', 'house'], 3: ['bell', 'star', 'snowflake'] };

const h = await startHarness();
try {
  for (let run = 1; run <= runs; run++) {
    const g = await h.open('chore:pryaniki', { time, lang, reset: run === 1 ? '1' : '0' });
    const info = () => g.eval(() => window.__pryaniki());
    const until = async (pred, what, timeout = 40000) => {
      const t0 = Date.now();
      for (;;) {
        const s = await info();
        if (pred(s)) return s;
        if (Date.now() - t0 > timeout) throw new Error(`run ${run}: timeout waiting for ${what}: ${JSON.stringify(s)}`);
        await g.wait(120);
      }
    };
    const shot = (name) => g.shot(`pryaniki-r${run}-${name}`);

    // 1. mix: drag the four ingredients into the bowl, then stir
    let s = await until((s) => s.step === 1 && s.items?.length === 4, 'ingredients');
    await g.wait(1000);
    await shot('1-mix');
    if (run >= 2) assert.ok(s.news >= 1, 'something new unlocked');
    for (let i = 0; i < 4; i++) {
      s = await info();
      const it = s.items[0];
      await g.drag([[it.x, it.y], [(it.x + s.bowlX) / 2, s.bowlY], [s.bowlX, s.bowlY + 40]], 16, 8);
      await until((q) => (q.items?.length ?? 0) < s.items.length || q.sub === 'stir', 'added ' + it.key, 8000);
      if (i === 1) { await g.wait(300); await shot('1-honey'); }
    }
    s = await until((s) => s.sub === 'stir' && s.stirX, 'stir');
    await g.circle(s.stirX, s.stirY, s.stirR, 1);
    await shot('1-stir');
    while ((await info()).step === 1) await g.circle(s.stirX, s.stirY, s.stirR, 1);

    // 2. roll
    s = await until((s) => s.step === 2 && s.boardX && !s.busy, 'roll');
    let first = true;
    while ((await info()).step === 2) {
      const pts = [];
      for (let k = 0; k < 6; k++) pts.push([s.boardX + (k % 3 - 1) * 30, k % 2 ? s.bottom : s.top]);
      await g.drag(pts, 16, 6);
      if (first) { first = false; await shot('2-roll'); }
    }

    // 3. cut with cutters
    s = await until((s) => s.step === 3 && s.cutters && s.spots && !s.busy, 'cutters');
    await g.wait(600);
    await shot('3-cutters');
    for (let i = 0; i < 3; i++) {
      s = await info();
      const c = s.cutters.find((c) => c.id === PICK[Math.min(run, 3)][i]) ?? s.cutters[i];
      const spot = s.spots[0];
      await g.drag([[c.x, c.y], [(c.x + spot.x) / 2, (c.y + spot.y) / 2 + s.lift], [spot.x, spot.y + s.lift]], 16, 8);
      await until((q) => q.cut > s.cut || q.step !== 3, 'cut ' + i, 8000);
      if (i === 1) { await g.wait(300); await shot('3-cut'); }
    }

    // 4. bake
    s = await until((s) => s.step === 4 && s.sub === 'tray' && s.trayX && !s.busy, 'tray');
    await shot('4-tray');
    await g.drag([[s.trayX, s.trayY], [s.ovenX, (s.trayY + s.ovenY) / 2], [s.ovenX, s.ovenY + 20]], 16, 10);
    s = await until((s) => s.sub === 'bake', 'baking');
    await g.wait(1500);
    await shot('4-baking');
    s = await until((s) => s.bake >= 0.84, 'golden', 60000);
    await shot('4-golden');
    await g.tap(s.tapX, s.tapY);
    await until((s) => s.sub === 'out', 'out');
    await g.wait(900);
    await shot('4-out');

    // 5. decorate three cookies
    for (let c = 0; c < 3; c++) {
      s = await until((s) => s.step === 5 && s.cookie === c && !s.busy && s.tools, 'cookie ' + c);
      const { cx, cy, R, tipOff } = s;
      const tool = (id) => s.tools.find((t) => t.id === id);
      const finger = (nx, ny) => [cx + nx * R, cy + ny * R + tipOff];
      // a ring of icing + a wavy line
      const ring = [];
      for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2; ring.push(finger(Math.cos(a) * 0.42, Math.sin(a) * 0.42 + 0.05)); }
      await g.drag(ring, 14, 3);
      const wave = [];
      for (let k = 0; k <= 8; k++) wave.push(finger(-0.4 + k * 0.1, 0.55 + (k % 2 ? -0.06 : 0.06)));
      await g.drag(wave, 14, 3);
      for (const [nx, ny] of [[0, -0.15], [-0.18, 0.05], [0.18, 0.05]]) { const [x, y] = finger(nx, ny); await g.tap(x, y); }
      if (tool('icing1')) {
        await g.tap(tool('icing1').x, tool('icing1').y);
        const heart = [];
        for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI * 2; heart.push(finger(Math.cos(a) * 0.15, Math.sin(a) * 0.15 + 0.05)); }
        await g.drag(heart, 14, 3);
        await g.tap(tool('icing0').x, tool('icing0').y);
      }
      await g.tap(tool('spr').x, tool('spr').y);
      for (const [nx, ny] of [[-0.25, 0.3], [0.25, 0.3]]) await g.tap(cx + nx * R, cy + ny * R);
      await g.tap(tool('drg').x, tool('drg').y);
      for (const [nx, ny] of [[0, -0.42], [-0.3, -0.28], [0.3, -0.28]]) await g.tap(cx + nx * R, cy + ny * R);
      await g.tap(tool('icing0').x, tool('icing0').y);
      await g.wait(300);
      const st = await info();
      assert.ok(st.items.i >= 2 && st.items.d >= 1, 'decorated: ' + JSON.stringify(st.items));
      await shot(`5-decorate-${c}`);
      await g.tap(st.nextX, st.nextY);
    }

    // 6. finale
    s = await until((s) => s.step === 6, 'finale');
    await g.wait(2200);
    await shot('6-plate');
    await g.wait(2500);
    await shot('7-result');
    console.log(`run ${run}:`, JSON.stringify({ bake: s.bake, quality: (await info()).quality }));
    const Hh = await g.eval(() => window.__game.scale.height);
    await g.tap(360, Hh / 2 + 190);
    await g.waitForScene('hub');
    const save = await g.save();
    assert.equal(save.chores.pryaniki.timesDone, run);
    assert.ok(save.stars >= 1);
    const ck = save.chores.pryaniki.state?.cookies;
    assert.equal(ck?.length, 3, '3 cookies saved');
    assert.ok(ck.every((c) => c.i.length >= 2 && c.d.length >= 2), 'icing + dragées saved');
    if (run >= 3) assert.ok(ck.some((c) => c.i.some((st) => st[0] === 1)), 'red icing used');
    console.log(`save size of cookies: ${JSON.stringify(ck).length} chars`);
    await g.wait(1500);
    await shot('8-hub');
    console.log(`✓ pryaniki run ${run}: timesDone=${save.chores.pryaniki.timesDone}, stars=${save.stars}`);
    if (run < runs) await g.page.close();
  }
} finally {
  await h.close();
}
