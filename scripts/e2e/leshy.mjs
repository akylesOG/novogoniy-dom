// Scripted run of the LESHY chore («Чаща Лешего», forest). Run:
//   node scripts/e2e/leshy.mjs [--visit 1] [--types hide,riddle] [--zone bog] [--seed 3] [--lang en] [--slow] [--safari] [--tag -x] [--clean] [--idle] [--lose] [--quality 2]
//   node scripts/e2e/leshy.mjs --sight 24        looks at the live picture of many hunts for anything that sets the Leshy apart (must be chance)
//   node scripts/e2e/leshy-bots.mjs              thousands of hunts without a screen
// ?lshFast=1 (2.4× clock), lshSeed, lshVisit (0 = first ever), lshTypes, lshZone, lshFr. Plays with a real pointer through window.__leshy:
// moves the light over suspects, plays tricks, reads the marks, accuses an innocent once (not with --clean), then the right one; sweeps the light up so
// that the forest parts (--idle lets the lantern do it); riddles, one wrong first; thanks him under the roots → result card → Continue → forest lobby.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const has = (k) => process.argv.includes(`--${k}`), arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const visit = arg('visit', '1'), types = arg('types', ''), zone = arg('zone', ''), tag = arg('tag', ''), slow = has('slow') ? 2.4 : 1;
const h = await startHarness({ safari: has('safari') });
try {
  if (has('sight')) { await sight(Number(arg('sight', '24'))); process.exitCode ??= 0; } else await play();
} finally { await h.close(); }

async function sight(n) {
  let hit = 0, chance = 0;
  for (let s = 0; s < n; s++) {
    const g = await h.open('chore:leshy', { time: '22:00', lshSeed: String(100 + s), lshVisit: String(s % 8), lshTypes: 'hide', lshFast: '1' });
    await g.page.waitForFunction(() => window.__leshy?.state === 'play' && !window.__leshy.busy, null, { timeout: 20000 });
    // 2 s of staring: which one moves, breathes, blinks or is painted unlike its twins the most?
    const r = await g.eval(async () => { const a = [], t0 = performance.now(); while (performance.now() - t0 < 2000) { a.push(window.__leshy.looks); await new Promise((q) => requestAnimationFrame(q)); } const N = a[0].length, score = a[0].map((_, i) => { let d = 0; for (const f of a) f[i].v.forEach((x, k) => { const mean = f.reduce((m, q) => m + q.v[k], 0) / N; d += Math.abs(x - mean) + Math.abs(x - a[0][i].v[k]); }); return d; }); const top = Math.max(...score), best = score.flatMap((x, i) => (x >= top - 1e-6 ? [i] : [])); return { guess: best[Math.floor(Math.random() * best.length)], ties: best.length, him: window.__leshy.hunt.him, n: N }; });
    if (r.guess === r.him) hit++; chance += 1 / r.n; await g.page.close();
  }
  console.log(`first sight, live picture: ${hit}/${n} right, chance ${chance.toFixed(1)}/${n}`); assert.ok(hit <= chance + 3 * Math.sqrt(chance), 'something gives him away at first sight');
}

async function play() {
  const params = { time: '22:00', lang: arg('lang', 'ru'), lshSeed: arg('seed', '3'), lshVisit: visit, ...(slow > 1 ? {} : { lshFast: '1' }), ...(types ? { lshTypes: types } : {}), ...(zone ? { lshZone: zone } : {}), ...(arg('quality') ? { quality: arg('quality') } : {}), ...(arg('fr') ? { lshFr: arg('fr') } : {}) };
  const g = await h.open('chore:leshy', params).catch(() => h.open('chore:leshy', params)); // a busy machine may need a second go
  const css = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left, c.top, c.width / window.__game.scale.width]; });
  const S = () => g.eval(() => { const s = window.__leshy, o = {}; for (const k of ['state', 'glade', 'type', 'light', 'kid', 'open', 'busy', 'exit', 'things', 'hunt', 'pick', 'plays', 'misses', 'riddle', 'him', 'moon', 'choices', 'tools', 'got', 'quality', 'done', 'H', 'R', 'KY', 'memory']) o[k] = s[k]; return o; });
  const shots = new Set(), once = async (k) => { if (!shots.has(k)) { shots.add(k); await g.shot(`leshy${tag}-${k}`); } };
  let down = false; const raw = (x, y) => g.page.mouse.move(css[0] + x * css[2], css[1] + y * css[2]);
  const light = async (x, y) => { const p = await g.eval(([a, b]) => window.__leshy.finger(a, b), [x, y]); if (!down) { await raw(p.x, p.y - 30); await g.page.mouse.down(); down = true; } await raw(p.x, p.y); };
  const up = async () => { if (down) { await g.page.mouse.up(); down = false; } }, near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;
  const until = async (f, ms = 6000) => { const t = Date.now(); let s; while (Date.now() - t < ms * slow) { s = await S(); if (f(s)) return s; await g.wait(25); } return s; };
  const look = async (x, y) => { await light(x, y); const s = await until((q) => near(q.light, { x, y }, 6), 2500); await up(); await g.wait(60); return s; };
  /** the place for the light that shows most of `want` */
  const spot = (s, want) => { let best, bs = 0; for (let x = 20; x <= 700; x += 20) for (let y = s.exit.y; y < s.kid.y; y += 20) { const on = s.things.filter((t) => t.i >= 0 && Math.hypot(t.x - x, (t.y - 30 - y) / s.KY) < s.R * 0.9).map((t) => t.i), v = on.filter((i) => want.includes(i)).length - on.length * 0.01; if (v > bs) { bs = v; best = { x, y }; } } return best; };
  const accuse = async (i) => { for (let k = 0; k < 6; k++) { const s = await S(), t = s.things.find((q) => q.i === i); if (s.pick?.i === i) { await once('3-pick'); await g.tap(s.pick.x, s.pick.y); return; } await g.tap(t.x, t.y - 30); await until((q) => q.pick?.i === i, 700); } throw new Error('cannot accuse ' + i); };

  let s, prev = '', wrongDone = has('clean'), wrongRiddle = false, tricks = 0; const guessed = new Set(), t0 = Date.now(), log = [], took = {};
  while (!(s = await S()).done) {
    if (Date.now() - t0 > Number(arg('limit', '300')) * 1000) throw new Error('timeout ' + JSON.stringify(s));
    const k = `${s.glade}:${s.type || s.state}`; if (k !== prev) { prev = k; await up(); console.log(((Date.now() - t0) / 1000).toFixed(1), k); log.push(k); }
    if (s.state === 'house') { await up(); if (s.choices.length) { await g.wait(500); await once('8-house'); const c = s.choices.find((q) => q.id === 'gift') ?? s.choices.find((q) => q.id === 'thanks'); await g.tap(c.x, c.y); await g.wait(700); } else await g.wait(80); continue; }
    if (s.state !== 'play') { await g.wait(40); continue; }
    if (s.open) { // the forest parts: one stroke of the light
      await up(); if (has('idle')) { await until((q) => q.state !== 'play', 14000); continue; }
      await once('5-open'); const x0 = s.light.x, y0 = s.light.y; for (let q = 1; q <= 14 && (await S()).state === 'play'; q++) { await light(x0 + (s.exit.x - x0) * (q / 14), y0 + (s.exit.y - 10 - y0) * (q / 14)); await g.wait(45 * slow); if (q === 11) await once('6-parting'); } await until((q) => q.state !== 'play', 5000); await up(); continue;
    }
    if (s.type === 'riddle') {
      if (!s.riddle) { await g.wait(60); continue; } let want = s.riddle; if (!wrongRiddle) { wrongRiddle = true; want = want === 'fir' ? 'stump' : 'fir'; }
      if (want === 'moon') { await g.tap(s.moon.x, s.moon.y); await g.wait(200); continue; } if (want === 'leshy') { await once('7-vain'); await g.tap(s.him.x, s.him.y - 60); await g.wait(200); continue; } if (want === 'kid') { await g.tap(s.kid.x, s.kid.y - 50); await g.wait(200); continue; }
      const c = s.things.find((t) => t.kind === want); if (!c.on) await look(c.x, c.y - 30); const q = (await S()).things.find((t) => t.kind === want && t.on); if (q) { await once('7-riddle'); await g.tap(q.x, q.y - 32); await g.wait(200); } continue;
    }
    if (s.busy || !s.hunt) { if (s.him && !s.hunt?.wrongs) await once('0-brag'); await g.wait(50); continue; }
    const c = s.hunt, key = s.glade; took[key] ??= { t: Date.now(), n: 0 }; await once('1-start');
    if (has('lose')) { const i = [...c.odd.keys()].find((q) => q !== c.him && !guessed.has(s.glade + ':' + q)); guessed.add(s.glade + ':' + i); await accuse(i); await until((q) => q.misses > s.misses); if (c.wrongs === 2) { await until((q) => q.him); await g.wait(900 * slow); await once('4-gaveup'); await until((q) => q.open, 15000); } continue; }
    if (!wrongDone && s.plays > 0) { // an odd innocent if there is one: its lodger must look out
      const goat = c.odd.findIndex((o, i) => o > 0 && i !== c.him), i = goat >= 0 ? goat : s.plays > 2 ? [...c.odd.keys()].find((q) => q !== c.him) : -1; if (i >= 0) { await accuse(i); wrongDone = true; const q = await until((r) => r.misses > 0); assert.equal(q.misses, 1, 'an innocent was accused'); if (goat >= 0) assert.ok(q.things.find((t) => t.i === i).lodger, 'its lodger looks out'); await g.wait(500 * slow); await once('4-innocent'); continue; }
    }
    if (c.suspects.length === 1) { const i = c.suspects[0]; assert.equal(i, c.him, 'the clues never lie'); took[key].n = s.plays; await accuse(i); await until((q) => q.him); took[key].t = (Date.now() - took[key].t) / 1000; await g.wait(1000 * slow); await once('4-caught'); await until((q) => q.open, 15000); continue; }
    // the next trick: on doubtful ones first, with a trick they have not seen
    const probes = s.tools.filter((t) => t.left && ['au', 'snow', 'coat', 'ginger'].includes(t.id)), helper = s.tools.find((t) => t.left && ['yarn', 'count'].includes(t.id)); let tool, at;
    if (helper && c.suspects.length > 3 && (helper.id === 'count' || c.suspects.length < c.n || s.plays > 0)) { tool = helper; const xs = s.things.filter((t) => c.suspects.includes(t.i)).map((t) => t.x).sort((a, b) => a - b), m = xs.length >> 1; at = { x: helper.id === 'yarn' ? (xs[m - 1] + xs[m]) / 2 : 360, y: s.kid.y - 160 }; }
    else { let bs = 0; for (const t of probes) { const want = c.suspects.filter((i) => c.seen[i][t.id] === undefined), p = want.length && spot(s, want); if (!p) continue; const v = want.filter((i) => { const q = s.things.find((r) => r.i === i); return Math.hypot(q.x - p.x, (q.y - 30 - p.y) / s.KY) < s.R * 0.9; }).reduce((a, i) => a + 1 + 0.2 * c.odd[i], 0) * (t.id === c.learnt ? 0.25 : 1) + t.left * 0.05; if (v > bs) { bs = v; tool = t; at = p; } } }
    if (!tool) { await g.wait(100); continue; } // he will lend some more
    await look(at.x, at.y); await once('1-light'); await g.tap(tool.x, tool.y); tricks++; const q = await until((r) => r.busy || r.plays > s.plays, 800); assert.ok(q.plays > s.plays, 'the trick was played: ' + tool.id);
    if (!shots.has('2-' + tool.id)) { await g.wait((tool.id === 'au' ? 620 : tool.id === 'snow' ? 700 : tool.id === 'count' ? 900 : 640) * slow); await once('2-' + tool.id); await until((r) => !r.busy); await g.wait(350); await once('2-' + tool.id + '-after'); }
    await until((r) => !r.busy);
  }
  await up(); const secs = (Date.now() - t0) / 1000; console.log('played', log.join(' → '), `${secs.toFixed(0)}s`, 'tricks', tricks, 'hunts', Object.values(took).map((q) => `${q.n} tricks ${q.t.toFixed(0)}s`).join(', '), 'misses', s.misses, 'got', s.got.join(), 'q', s.quality.toFixed(2), 'fr', s.memory.fr);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:leshy').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 30000 }); await g.wait(1600); await once('9-result');
  await g.tap(360, s.H / 2 + 190); await g.waitForScene('forest', 60000); await g.wait(400);
  const rec = (await g.save()).chores.leshy; assert.equal(rec.timesDone, 1); assert.ok(rec.bestStars >= 1); for (const id of s.got) assert.ok(rec.state.items[id] > 0, 'kept ' + id); assert.ok(rec.state.fr > 0, 'friendship grew'); assert.equal(rec.state.nights, 1);
  assert.deepEqual(await g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('leshy.') || k.startsWith('forest.leshy.'))), [], 'textures freed');
  assert.equal(g.errors.length, 0, g.errors.join('\n')); console.log(`✓ leshy: ${rec.bestStars}★, ${Object.keys(rec.state.items).length} things, friendship ${rec.state.fr}`);
}
