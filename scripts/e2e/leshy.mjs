// Scripted run of the LESHY chore («Чаща Лешего», forest). Run:
//   node scripts/e2e/leshy.mjs [--visit 1] [--types path,hide,riddle] [--zone bog] [--seed 3] [--lang en] [--slow] [--safari] [--tag -x]
// ?lshFast=1 (2.4× clock), lshSeed, lshVisit (0 = first ever), lshTypes, lshZone, lshFr. Plays with a real pointer through window.__leshy:
// lights a tree, slides the light off it (the solver says which way), leads the kid; accuses an innocent, finds the Leshy; answers riddles
// with the lantern (one wrong first); uses the coat; says thank you under the roots → result card → Continue → forest lobby.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const has = (k) => process.argv.includes(`--${k}`), arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const visit = arg('visit', '1'), types = arg('types', ''), zone = arg('zone', ''), tag = arg('tag', ''), slow = has('slow') ? 2.4 : 1;
const h = await startHarness({ safari: has('safari') });
try {
  const params = { time: '22:00', lang: arg('lang', 'ru'), lshSeed: arg('seed', '3'), lshVisit: visit, ...(slow > 1 ? {} : { lshFast: '1' }), ...(types ? { lshTypes: types } : {}), ...(zone ? { lshZone: zone } : {}), ...(arg('fr') ? { lshFr: arg('fr') } : {}) };
  const g = await h.open('chore:leshy', params).catch(() => h.open('chore:leshy', params)); // a busy machine may need a second go
  const css = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left, c.top, c.width / window.__game.scale.width]; });
  const S = () => g.eval(() => { const s = window.__leshy, o = {}; for (const k of ['state', 'glade', 'type', 'light', 'kid', 'open', 'exit', 'things', 'next', 'riddle', 'him', 'moon', 'choices', 'tools', 'steps', 'got', 'quality', 'done', 'wrongs', 'H', 'reversed', 'flipped', 'memory']) o[k] = s[k]; return o; });
  const shots = new Set(), once = async (k) => { if (!shots.has(k)) { shots.add(k); await g.shot(`leshy${tag}-${k}`); } };
  let down = false; const raw = (x, y) => g.page.mouse.move(css[0] + x * css[2], css[1] + y * css[2]);
  const light = async (x, y) => { const p = await g.eval(([a, b]) => window.__leshy.finger(a, b), [x, y]); await raw(p.x, p.y); if (!down) { await g.page.mouse.down(); down = true; await raw(p.x, p.y - 24); await raw(p.x, p.y); } };
  const up = async () => { if (down) { await g.page.mouse.up(); down = false; } }, near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;
  const until = async (f, ms = 2500) => { const t = Date.now(); let s; while (Date.now() - t < ms * slow) { s = await S(); if (f(s)) return s; await g.wait(25); } return s; };
  const look = async (x, y) => { await light(x, y); return until((s) => near(s.light, { x, y }, 34)); };

  let s, prev = '', wrongDone = false, coat = false, wrongRiddle = false, lures = 0; const t0 = Date.now(), log = [];
  while (!(s = await S()).done) {
    if (Date.now() - t0 > Number(arg("limit", "300")) * 1000) throw new Error('timeout ' + JSON.stringify(s));
    const k = `${s.glade}:${s.type || s.state}`; if (k !== prev) { prev = k; await up(); console.log(((Date.now() - t0) / 1000).toFixed(1), k, 'steps', s.steps); log.push(k); }
    if (s.state === 'house') { await up(); if (s.choices.length) { await g.wait(500); await once('5-house'); const c = s.choices.find((q) => q.id === 'gift') ?? s.choices.find((q) => q.id === 'thanks'); await g.tap(c.x, c.y); await g.wait(700); await once('6-friend'); } else await g.wait(80); continue; }
    if (s.state !== 'play') { await g.wait(40); continue; }
    if (s.type === 'hide' && !s.open) {
      const him = s.things.find((t) => t.him); if (!him || s.him) { await g.wait(60); continue; }
      const c = wrongDone ? him : s.things.find((t) => !t.him && ['stump', 'hay', 'snowman', 'bush'].includes(t.kind)); await up(); if (!c) continue;
      const tool = s.tools.find((t) => t.id === 'coat' && t.left); if (wrongDone && tool && !coat) { coat = true; await g.tap(tool.x, tool.y); await g.wait(650); await once('3-coat'); }
      if (!c.on) { await look(c.x, c.y - 30); await up(); await g.wait(150); await once('1-hide'); }
      const q = (await S()).things.find((t) => (c.him ? t.him : t.cell === c.cell)); if (!q?.on || q.moving) continue; await g.tap(q.x, q.y - 32); await g.wait(200); s = await S();
      if (c.him) { if (s.him) { await g.wait(500 * slow); await once('4-caught'); } } else { assert.ok(s.wrongs > 0, 'an innocent was accused'); wrongDone = true; await once('2-innocent'); } continue;
    }
    if (s.type === 'riddle' && !s.open) {
      if (!s.riddle) { await g.wait(60); continue; } await up(); let want = s.riddle; if (!wrongRiddle) { wrongRiddle = true; want = want === 'fir' ? 'stump' : 'fir'; }
      if (want === 'moon') { await g.tap(s.moon.x, s.moon.y); await g.wait(200); continue; } if (want === 'leshy') { await once('7-vain'); await g.tap(s.him.x, s.him.y - 60); await g.wait(200); continue; } if (want === 'kid') { await g.tap(s.kid.x, s.kid.y - 50); await g.wait(200); continue; }
      const c = s.things.find((t) => t.kind === want); if (!c.on) { await look(c.x, c.y - 30); await up(); await g.wait(120); } const q = (await S()).things.find((t) => t.kind === want && t.on && !t.moving); if (q) { await once('7-riddle'); await g.tap(q.x, q.y - 32); await g.wait(200); } continue;
    }
    // lead or lure
    const n = s.next; if (!n || (!n.walk && !n.lure)) { await g.wait(60); continue; }
    if (n.walk) {
      if (!near(s.light, { x: s.kid.x, y: s.kid.y - 30 }, 175)) await look(s.kid.x, s.kid.y - 30);
      if (n.walk.length < 2) { await light(s.exit.x, s.exit.y + 60); await g.wait(60); continue; }
      const c = n.walk[1], p = await g.eval((q) => window.__leshy.at(q), c); await light(p.x, p.y - 30); await until((q) => q.kid.cell === c || q.state !== 'play', 700); continue;
    }
    // come from the far side, so only this tree feels the light leave
    await look(n.lure.x + n.dx * 65, n.lure.y + n.dy * 60); await g.wait(230 * slow); await once(`0-lit-${s.glade}`); const a = (await S()).steps; await look(n.lure.x + n.dx * 215, n.lure.y + n.dy * 200); lures++; await until((q) => q.steps > a, 700); await g.wait(420 * slow);
    if (has('trace')) { const q = await S(); console.log(n.kind, n.lure.x, Math.round(n.lure.y), 'd', n.dx, n.dy, 'left', n.left, '| movers', q.things.filter((t) => ['fir', 'birch'].includes(t.kind)).map((t) => t.kind[0] + t.cell).join(' '), 'kid', q.kid.cell, 'steps', a, '→', q.steps); }
    if (lures > 60) throw new Error('lured in circles ' + JSON.stringify(s));
  }
  await up(); const secs = (Date.now() - t0) / 1000; console.log('played', log.join(' → '), `${secs.toFixed(0)}s`, 'lures', lures, 'steps', s.steps, 'got', s.got.join(), 'q', s.quality.toFixed(2), 'fr', s.memory.fr);
  assert.equal(new Set(log.filter((k) => !k.includes('house') && !k.includes('end'))).size, types ? types.split(',').length : 3, 'every glade played');
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:leshy').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 30000 }); await g.wait(1600); await once('8-result');
  await g.tap(360, s.H / 2 + 190); await g.waitForScene('forest', 60000); await g.wait(400);
  const rec = (await g.save()).chores.leshy; assert.equal(rec.timesDone, 1); assert.ok(rec.bestStars >= 1); for (const id of s.got) assert.ok(rec.state.items[id] > 0, 'kept ' + id); assert.ok(rec.state.fr > 0, 'friendship grew');
  assert.deepEqual(await g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('leshy.') || k.startsWith('forest.leshy.'))), [], 'textures freed');
  assert.equal(g.errors.length, 0, g.errors.join('\n')); console.log(`✓ leshy: ${rec.bestStars}★, ${Object.keys(rec.state.items).length} things, friendship ${rec.state.fr}`);
} finally { await h.close(); }
