/**
 * Play the game by hand from the command line, seeing only the screen. For blind playtests: the game is PAUSED between commands,
 * so thinking takes no game time; every command runs in real time and returns a picture (or a film strip of what happened).
 *
 *   node scripts/play.mjs start chore:glass [--port 7801] [--lang en] [--short] [--quality 2] [--time 22:00] [--params "a=1&b=2"]   (runs in the background)
 *   node scripts/play.mjs tap 360 1200            coordinates are those of the picture: 720 wide
 *   node scripts/play.mjs hold 360 900 1500       press for 1500 ms without moving
 *   node scripts/play.mjs drag 100,900 600,900 [ms=600] [--keep]   through any number of points; --keep = don't lift the finger
 *   node scripts/play.mjs move 300,500 [ms] · up  continue / end a drag that was kept down
 *   node scripts/play.mjs circle 360 900 120 2 [ms=2000]           radius, turns (negative = the other way)
 *   node scripts/play.mjs wait 2000 · look · back (browser back) · reload (keeps the save) · stop
 *   Options for every action: --film 6 (frames in the strip, default 1 picture at the end; use it to see motion), --port N
 */
import { spawn } from 'node:child_process';
import { createServer as http } from 'node:http';
import { mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2), opt = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = ['short', 'keep', 'serve'].includes(k) ? true : argv[++i]; } else pos.push(argv[i]);
const port = Number(opt.port ?? 7801), dir = resolve('tests/shots/play', String(port));

if (!opt.serve) {
  if (pos[0] === 'start') {
    mkdirSync(dir, { recursive: true }); const log = openSync(`${dir}/log.txt`, 'w');
    spawn(process.execPath, [process.argv[1], ...argv, '--serve'], { detached: true, stdio: ['ignore', log, log] }).unref();
    for (let i = 0; i < 90; i++) { await new Promise((r) => setTimeout(r, 700)); try { console.log(await (await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: JSON.stringify({ pos: ['look'], opt }) })).text()); process.exit(0); } catch { /* starting */ } }
    console.log('did not start:\n' + readFileSync(`${dir}/log.txt`, 'utf8').slice(-1500)); process.exit(1);
  }
  try { console.log(await (await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', body: JSON.stringify({ pos, opt }) })).text()); } catch { console.log('not running: use start first'); process.exit(1); }
  process.exit(0);
}

const { createServer } = await import('vite'), { chromium } = await import('playwright'), { gpuLaunch } = await import('./lib/browser.mjs');
mkdirSync(dir, { recursive: true });
const vite = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await vite.listen();
const vh = opt.short ? 659 : 852, b = await chromium.launch(gpuLaunch), ctx = await b.newContext({ viewport: { width: 393, height: vh }, deviceScaleFactor: 2, hasTouch: true }), page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e.message)));
const q = new URLSearchParams({ mute: '1', time: opt.time ?? '20:00', lang: opt.lang ?? 'ru', ...(opt.quality ? { quality: opt.quality } : {}) });
const url = `http://127.0.0.1:${vite.httpServer.address().port}/?scene=${pos[1] ?? 'start'}&${q}${opt.params ? '&' + opt.params : ''}`;
const ready = () => page.waitForFunction(() => window.__sceneReady && window.__game?.scene.getScenes(true).length, null, { timeout: 60000 });
const pause = (on) => page.evaluate((v) => { const l = window.__game?.loop; if (l) v ? l.sleep() : l.wake(); }, on).catch(() => {});
await page.goto(url); await ready(); await page.waitForTimeout(1800); await pause(true);
const S = 393 / 720, pt = (s) => s.split(',').map((v) => Number(v) * S);
let n = 0, cur = [196, 400];
const glide = async (pts, ms) => { const seg = []; let len = 0, a = cur; for (const p of pts) { const d = Math.hypot(p[0] - a[0], p[1] - a[1]); seg.push([a, p, d]); len += d; a = p; }
  for (const [u, v, d] of seg) { const t = (ms * d) / (len || 1), k = Math.max(2, Math.round(t / 16)), t0 = Date.now(); for (let i = 1; i <= k; i++) { await page.mouse.move(u[0] + ((v[0] - u[0]) * i) / k, u[1] + ((v[1] - u[1]) * i) / k); const w = t0 + (t * i) / k - Date.now(); if (w > 1) await page.waitForTimeout(w); } } cur = a; };

const act = async ({ pos: p, opt: o }) => {
  const [c, ...a] = p, film = Math.min(12, Number(o.film ?? 1)), frames = []; let on = true;
  if (c === 'stop') { setTimeout(async () => { await b.close(); await vite.close(); process.exit(0); }, 50); return 'stopped'; }
  await pause(false);
  const shoot = async () => frames.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
  const filming = film > 1 ? (async () => { while (on) { await shoot(); await page.waitForTimeout(60); } })() : null;
  if (c === 'tap') { cur = [a[0] * S, a[1] * S]; await page.mouse.move(...cur); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up(); await page.waitForTimeout(700); }
  else if (c === 'hold') { cur = [a[0] * S, a[1] * S]; await page.mouse.move(...cur); await page.mouse.down(); await page.waitForTimeout(Number(a[2] ?? 1000)); if (!o.keep) await page.mouse.up(); await page.waitForTimeout(350); }
  else if (c === 'drag' || c === 'move') { const pts = a.filter((s) => s.includes(',')).map(pt), ms = Number(a.find((s) => !s.includes(',')) ?? 600); if (c === 'drag') { cur = pts.shift(); await page.mouse.move(...cur); await page.mouse.down(); await page.waitForTimeout(50); } await glide(pts, ms); if (c === 'drag' && !o.keep) { await page.mouse.up(); await page.waitForTimeout(450); } }
  else if (c === 'circle') { const [x, y, r, turns, ms = 2000] = a.map(Number), k = Math.max(12, Math.round(Math.abs(turns) * 40)), at = (i) => { const w = (i / k) * turns * Math.PI * 2; return [(x + Math.cos(w) * r) * S, (y + Math.sin(w) * r) * S]; }; cur = at(0); await page.mouse.move(...cur); await page.mouse.down(); await glide(Array.from({ length: k }, (_, i) => at(i + 1)), ms); if (!o.keep) await page.mouse.up(); await page.waitForTimeout(350); }
  else if (c === 'up') { await page.mouse.up(); await page.waitForTimeout(450); }
  else if (c === 'wait') await page.waitForTimeout(Math.min(60000, Number(a[0] ?? 1000)));
  else if (c === 'back') { await page.goBack().catch(() => {}); await page.waitForTimeout(1200); }
  else if (c === 'reload') { await page.goto(url); await ready(); await page.waitForTimeout(1800); }
  else if (c !== 'look') { await pause(true); return 'unknown command: ' + c; }
  on = false; await filming; await shoot(); await pause(true);
  const pick = film > 1 ? Array.from({ length: Math.min(film, frames.length) }, (_, i) => frames[Math.round((i * (frames.length - 1)) / (Math.min(film, frames.length) - 1 || 1))]) : [frames.at(-1)], file = `${dir}/${String(++n).padStart(3, '0')}-${c}.png`;
  const png = await (await tool()).evaluate(async ([list, w]) => { const im = await Promise.all(list.map((s) => new Promise((d) => { const i = new Image(); i.onload = () => d(i); i.src = 'data:image/jpeg;base64,' + s; }))), h = Math.round((w * im[0].height) / im[0].width), cols = Math.min(6, im.length), cv = document.createElement('canvas'); cv.width = w * cols; cv.height = h * Math.ceil(im.length / cols); const g = cv.getContext('2d'); im.forEach((i, k) => g.drawImage(i, (k % cols) * w, Math.floor(k / cols) * h, w, h)); return cv.toDataURL('image/png').split(',')[1]; }, [pick, pick.length > 1 ? 360 : 720]);
  writeFileSync(file, Buffer.from(png, 'base64')); return `${file}${pick.length > 1 ? ` (${pick.length} frames, left to right)` : ''}${errors.length ? `\nPAGE ERRORS: ${errors.splice(0).join(' | ')}` : ''}`;
};
let tp; const tool = async () => (tp ??= await ctx.newPage());
let chain = Promise.resolve();
http((req, res) => { let s = ''; req.on('data', (d) => (s += d)); req.on('end', () => { chain = chain.then(() => act(JSON.parse(s))).then((r) => res.end(r), (e) => res.end('error: ' + e.message)); }); }).listen(port, '127.0.0.1');
setTimeout(() => process.exit(0), 6 * 3600e3);
