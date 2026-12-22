// Scripted play-through of the gingerbread chore. Run: node scripts/e2e/pryaniki.mjs [--lang en] [--time 22:00] [--runs 3] [--slow] [--safari]
// Every run plays melt → mix → spices → knead → chill → roll → cut (re-roll scraps) → bake (rotate) → orders → finish.
// Runs 1 and 3 hang a cookie on the tree, run 2 packs the gift box. Then an old-format save must still open in the hub.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const runs = Number(arg('runs', '3'));
const fast = process.argv.includes('--slow') ? {} : { pryFast: '1' };

const safari = process.argv.includes('--safari'); // short screen (browser bars visible)
const h = await startHarness({ safari });
/** Software GL is slow on a busy machine (and Phaser clamps big frame steps): draw only 1 frame in 40, all of them for a screenshot. */
const lighten = (g) => g.eval(() => {
  const m = window.__game.scene, draw = m.render.bind(m);
  let n = 0;
  window.__drawAll = false; window.__drawn = 0;
  m.render = (r) => { if (window.__drawAll || n++ % 40 === 0) { draw(r); window.__drawn++; } };
});
try {
  let oldCookies;
  for (let run = 1; run <= runs; run++) {
    const g = await h.open('chore:pryaniki', { time, lang, reset: run === 1 ? '1' : '0', ...fast });
    await lighten(g);
    const t0 = Date.now();
    const info = () => g.eval(() => window.__pryaniki());
    const log = (m) => console.log(`  [${Math.round((Date.now() - t0) / 1000)} s] ${m}`);
    const until = async (pred, what, timeout = 40000) => {
      const t = Date.now();
      for (;;) {
        const s = await info();
        if (pred(s)) return s;
        if (Date.now() - t > timeout) { await shot('timeout'); throw new Error(`run ${run}: timeout waiting for ${what}: ${JSON.stringify(s)}`); }
        await g.wait(100);
      }
    };
    const shot = async (name) => {
      await g.eval(() => { window.__drawAll = true; window.__drawn = 0; });
      await g.page.waitForFunction(() => window.__drawn >= 2);
      await g.shot(`pryaniki-${safari ? 's' : 'r'}${run}-${name}`);
      await g.eval(() => { window.__drawAll = false; });
    };
    const addItems = async (sub, n) => {
      let s = await until((q) => q.sub === sub && q.items?.length === n, sub + ' items');
      for (let i = 0; i < n; i++) {
        s = await info();
        const it = s.items[0];
        await g.drag([[it.x, it.y], [(it.x + s.bowlX) / 2, s.bowlY + 60], [s.bowlX, s.bowlY + 40]], 16, 8);
        await until((q) => q.sub !== sub || q.items.length < s.items.length, 'added ' + it.key, 8000);
      }
    };

    // 1. melt: hold the knob, keep the marker in the green zone
    await addItems('pan', 2);
    let s = await until((q) => q.sub === 'melt' && q.knobX, 'melt');
    if (run >= 2) assert.ok(s.news >= 1, 'something new unlocked');
    await g.eval(() => { // a thermostat finger: reacts inside the page, so slow test machines don't overheat the pan
      const k = window.__pryaniki(), c = window.__game.canvas, r = c.getBoundingClientRect(), z = r.width / window.__game.scale.width;
      const send = (type) => window.__game.input.manager && c.dispatchEvent(new MouseEvent(type, { bubbles: true, buttons: type === 'mousedown' ? 1 : 0, button: 0, clientX: r.left + k.knobX * z, clientY: r.top + k.knobY * z }));
      let on = false;
      const t = setInterval(() => {
        const q = window.__pryaniki();
        const want = q.sub === 'melt' && q.temp < (on ? 0.64 : 0.54);
        if (want !== on) { on = want; send(on ? 'mousedown' : 'mouseup'); }
        if (q.sub !== 'melt') clearInterval(t);
      }, 30);
    });
    await until((q) => q.melt > 0.4, 'melting', 60000);
    await shot('1-melt');
    s = await until((q) => q.marks.melt, 'melted', 60000);
    assert.ok(s.marks.melt > 0.9, 'melted without burning');

    // flour, honey, egg; then sniff and shake the spices
    await addItems('add', 3);
    s = await until((q) => q.sub === 'spice' && q.jars, 'spices');
    log('spices');
    for (const j of s.jars) await g.tap(j.x, j.y);
    for (const j of s.jars) {
      const n = s.need[j.si], pts = [[j.x, j.y], [s.bowlX, s.bowlY]];
      for (let k = 0; k < n; k++) pts.push([s.bowlX, s.bowlY - 70], [s.bowlX, s.bowlY + 10]);
      await g.drag(pts, 14, 6);
      if (j === s.jars[1]) await shot('1-spice');
    }
    s = await until((q) => q.sub === 'stir' && q.stirX, 'stir');
    log('stir');
    assert.equal(s.marks.spice, 1, 'spices as in the recipe: ' + JSON.stringify(s.got));
    while ((await info()).sub === 'stir') await g.circle(s.stirX, s.stirY, s.stirR, 1);
    s = await until((q) => q.sub === 'knead' && q.kneadX, 'knead');
    log('knead');
    await g.wait(600);
    while ((await info()).sub === 'knead') { await g.drag([[s.kneadX - 110, s.kneadY - 40], [s.kneadX + 110, s.kneadY + 40], [s.kneadX + 60, s.kneadY - 90]], 14, 6); if ((await info()).sub !== 'chill') await g.wait(20); }
    s = await until((q) => q.sub === 'chill' && q.winX, 'chill');
    log('chill');
    await g.wait(150);
    await g.drag([[s.kneadX, s.kneadY], [s.winX, s.winY + 40]], 16, 12);
    await until((q) => q.sub === 'cooling', 'cooling');
    await g.wait(500); await shot('1-chill');

    // 2. roll where it is still thick
    s = await until((q) => q.step === 2 && q.thick && !q.busy, 'roll');
    log('roll');
    let rolls = 0;
    while ((s = await info()).step === 2 && !s.busy && s.thick.length) {
      const c = s.thick[Math.floor(s.thick.length / 2)], d = 215 * s.sc;
      await g.drag([[c.x, s.boardY - d], [c.x, s.boardY + d], [c.x, s.boardY - d]], 14, 8);
      if (++rolls === 3) await shot('2-roll');
    }

    // 3. cut: ordered shapes first, then as many as fit; re-roll the scraps once
    s = await until((q) => q.step === 3 && q.cutters && !q.busy, 'cutters');
    log('cutters');
    const want = [...s.orders.map((o) => o.s), 'mitten', 'heart', 'angel', 'star', 'bell', 'horse'];
    const cutAll = async (cap) => {
      for (const id of [...want, ...want]) {
        s = await info();
        if (s.step !== 3 || s.cut >= cap) return;
        const c = s.cutters.find((q) => q.id === id);
        const spot = c && await g.eval((q) => window.__pryanikiSpot(q), id);
        if (!spot) continue;
        await g.drag([[c.x, c.y], [(c.x + spot.x) / 2, (c.y + spot.y) / 2 + s.lift], [spot.x, spot.y + s.lift]], 14, 7);
        await until((q) => q.cut > s.cut || q.step !== 3, 'cut ' + id, 8000);
      }
    };
    await cutAll(8);
    await g.wait(250); await shot('3-cut');
    s = await info();
    const first = s.cut;
    await g.tap(s.scrapX, s.btnY);
    s = await until((q) => q.sub2 === 'roll', 're-roll');
    while ((await info()).sub === 'reroll') await g.drag([[s.boardX, s.boardY - 180], [s.boardX, s.boardY + 180], [s.boardX, s.boardY - 180]], 14, 6);
    await cutAll(11);
    s = await info();
    assert.ok(s.cut > first, 'scraps gave more cookies');
    await shot('3-scraps');
    console.log(`cookies ${s.cut}, dough used ${Math.round(s.used * 100)} %`);
    await g.tap(s.bakeX, s.btnY);

    // 4. bake: rotate halfway, take out golden
    s = await until((q) => q.step === 4 && q.sub === 'tray' && q.trayX && !q.busy, 'tray');
    log('tray');
    await g.drag([[s.trayX, s.trayY], [s.ovenX, (s.trayY + s.ovenY) / 2], [s.ovenX, s.ovenY + 20]], 16, 10);
    s = await until((q) => q.sub === 'bake' && q.bake >= 0.43, 'half baked');
    await shot('4-half');
    s = await info();
    await g.tap(s.rotX, s.rotY);
    await until((q) => q.rotated, 'rotated', 5000);
    s = await until((q) => q.bake >= 0.84, 'golden', 60000);
    await g.tap(s.tapX, s.tapY);
    await until((q) => q.sub === 'out', 'out');
    await g.wait(1000); await shot('4-out');

    // 5. decorate: fulfil the orders, one free design
    for (let c = 0; c < 3; c++) {
      s = await until((q) => q.step === 5 && q.cookie === c && !q.busy && q.tools, 'cookie ' + c);
      const { cx, cy, R, tipOff } = s;
      const tool = async (id) => { const t = s.tools.find((q) => q.id === id); await g.tap(t.x, t.y); };
      const finger = (nx, ny) => [cx + nx * R, cy + ny * R + tipOff];
      const spots = [[0, -0.1], [-0.25, 0.2], [0.25, 0.2], [0, 0.4], [0.05, 0.15]];
      const o = s.orders.find((q) => q.s === s.shape && !q.done);
      const col = o?.c ?? 2;
      const line = (y) => g.drag([finger(-0.35, y), finger(0, y + 0.06), finger(0.35, y)], 14, 5);
      if (o?.need === 'dip' || !o) {
        await tool(`icing${col}`); await tool('dip');
        await until((q) => q.dipping, 'dip bowl', 4000);
        await g.wait(500);
        // press, pull the cookie into the glaze, let go
        await g.drag([[cx, cy], [cx, cy + R * 0.95]], 16, 12);
        if (c === 2) await shot('5-dip');
        await until((q) => !q.dipping && !q.busy && q.items.dp === col, 'dipped', 6000);
      } else if (o.need !== 'lines') { await tool(`icing${col}`); await tool('fill'); await g.tap(cx, cy + R * 0.1); }
      if (o?.need === 'lines') { await tool(`icing${col}`); for (const y of [-0.12, 0.05, 0.22]) await line(y); }
      await tool(o?.need === 'dots' ? (col === 0 ? 'icing1' : 'icing0') : 'icing0');
      if (o?.need === 'dots') for (const [x, y] of spots) await g.tap(...finger(x, y)); else await line(0.3);
      await tool('spr');
      for (const [x, y] of spots.slice(1, 3)) await g.tap(cx + x * R, cy + y * R);
      await tool('drg');
      for (const [x, y] of [[0, 0.02], [-0.14, 0.12], [0.14, 0.12]]) await g.tap(cx + x * R, cy + y * R);
      await g.wait(300);
      const st = await info();
      await shot(`5-decorate-${c}`);
      await g.tap(c === 2 ? st.doneX : st.nextX, st.nextY);
    }

    // 6. finish
    s = await until((q) => q.step === 6 && q.sub === 'choose' && q.chooseY, 'choose');
    log('choose');
    assert.ok(s.orders.every((o) => o.done), 'orders done: ' + JSON.stringify(s.orders));
    const moveItem = async (sub, dy = 0) => {
      const q = await until((x) => x.sub === sub, sub, 12000);
      await g.wait(250);
      await g.drag([[q.item.x, q.item.y], [q.target.x, q.target.y + dy]], 16, 12);
    };
    if (run % 2) {
      await g.tap(s.treeX, s.chooseY);
      s = await until((q) => q.sub === 'pick', 'pick');
      await g.tap(s.picks[0].x, s.picks[0].y);
      await moveItem('thread', 30);
      s = await until((q) => q.sub === 'tie', 'tie');
      await shot('6-tie');
      await g.tap(s.item.x, s.item.y);
      await moveItem('hang', 40);
    } else {
      await g.tap(s.boxX, s.chooseY);
      await moveItem('tissue', 40);
      for (let i = 0; i < 3; i++) await moveItem('pack', 40);
      await g.wait(300); await shot('6-box');
      await moveItem('lid', 40);
      await moveItem('bow', 20);
    }
    s = await until((q) => q.sub === 'end', 'end');
    await g.wait(900); await shot('6-finish');
    s = await until((q) => q.quality !== undefined, 'result');
    await g.wait(1800); await shot('7-result');
    console.log(`run ${run}: ${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify({ quality: s.quality, marks: s.marks }));
    const Hh = await g.eval(() => window.__game.scale.height);
    await g.tap(360, Hh / 2 + 190);
    await g.waitForScene('hub');
    const save = await g.save();
    const rec = save.chores.pryaniki, st = rec.state;
    assert.equal(rec.timesDone, run);
    assert.equal(rec.bestStars, 3);
    assert.equal(st.cookies.length, 3, '3 cookies saved');
    assert.equal(st.tree.length, Math.ceil(run / 2), 'tree cookies are kept');
    assert.equal(st.box, run % 2 === 0);
    oldCookies = st.cookies.map(({ dp: _dp, ...c }) => c);
    await g.wait(1500); await shot('8-hub');
    console.log(`✓ pryaniki run ${run}: stars=${save.stars}, state ${JSON.stringify(st).length} chars`);
    await g.page.close();
  }

  // a save from before this version: { day, cookies } without tree / box / dip
  const g = await h.open('hub', { time, lang, reset: '0' });
  await g.eval((ck) => { const s = JSON.parse(localStorage.getItem('cozy-ny.save')); s.chores.pryaniki.state = { day: '2026-12-01', cookies: ck }; localStorage.setItem('cozy-ny.save', JSON.stringify(s)); }, oldCookies);
  const warns = [];
  g.page.on('console', (m) => { if (/hubDraw failed/.test(m.text())) warns.push(m.text()); });
  await g.page.reload();
  await g.waitForScene('hub');
  await g.wait(800);
  assert.deepEqual(warns, []);
  assert.equal((await g.save()).chores.pryaniki.state.tree, undefined, 'old-format state was loaded');
  console.log('✓ old save loads');
} finally {
  await h.close();
}
