#!/usr/bin/env node
/**
 * Cross-device matrix: main scenes on Android phones, iPhone, a foldable, a tablet and desktop (Playwright device
 * emulation), one contact sheet per device + per-device checks (canvas size, fonts, errors, rotate overlay).
 *
 *   node scripts/devices.mjs [--engine chromium|firefox|webkit] [--devices "Pixel 7,iPad Mini"] [--scenes start,hub]
 *                            [--out tests/shots/devices] [--time 17:00]
 * Sheets: <out>/<device>.png (scenes side by side). Exit code 1 on page errors / scenes that never became ready.
 */
import { createServer } from 'vite';
import { chromium, firefox, webkit, devices } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { settleFades } from './lib/harness.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => {
  if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : 'true']);
  return acc;
}, []));
const engineName = args.engine ?? 'chromium';
const engine = { chromium, firefox, webkit }[engineName];
const out = resolve(args.out ?? 'tests/shots/devices');
mkdirSync(out, { recursive: true });
const scenes = (args.scenes ?? 'start,hub,map,chore:olivier,chore:sled,radio').split(',');
const time = args.time ?? '17:00';

const strip = ({ defaultBrowserType: _d, ...d }) => (engineName === 'firefox' ? (({ isMobile: _m, ...r }) => r)(d) : d);
const androidUA = devices['Pixel 7'].userAgent;
const DEVICES = {
  'Pixel 7': devices['Pixel 7'],
  'Pixel 5': devices['Pixel 5'],
  'Galaxy S9+': devices['Galaxy S9+'],
  'Galaxy S8': devices['Galaxy S8'],
  'Moto G4': devices['Moto G4'],
  'Fold 344x882': { ...devices['Pixel 7'], viewport: { width: 344, height: 882 }, screen: { width: 344, height: 882 }, deviceScaleFactor: 3 },
  'Tall 412x915': { ...devices['Pixel 7'], userAgent: androidUA, viewport: { width: 412, height: 915 }, screen: { width: 412, height: 915 } },
  'iPhone 15': devices['iPhone 15'],
  'iPad Mini': devices['iPad Mini'],
  'Desktop 1280x800': { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
  'Pixel 7 landscape': devices['Pixel 7 landscape'],
};
const pick = args.devices ? args.devices.split(',') : Object.keys(DEVICES);

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await engine.launch();
let failed = 0;
const summary = [];
try {
  for (const name of pick) {
    const dev = strip(DEVICES[name]);
    const ctx = await browser.newContext(dev);
    const shots = [];
    const info = { device: name, viewport: `${dev.viewport.width}x${dev.viewport.height}` };
    for (const scene of scenes) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.routeWebSocket(/.*/, () => {});
      try {
        await page.goto(`${base}?${new URLSearchParams({ scene, time, lang: 'ru', reset: '1', mute: '1' })}`);
        await page.waitForFunction((k) => window.__sceneReady === k, scene, { timeout: 30000 });
        await page.waitForTimeout(1200);
        await settleFades(page);
        const f = `${out}/${name.replace(/\W+/g, '_')}_${scene.replace(/:/g, '-')}.png`;
        await page.screenshot({ path: f });
        shots.push([scene, f]);
        if (scene === scenes[0]) Object.assign(info, await page.evaluate(() => {
          const g = window.__game; const r = g.canvas.getBoundingClientRect();
          return {
            H: g.scale.height, canvas: `${g.canvas.width}x${g.canvas.height}`, css: `${Math.round(r.width)}x${Math.round(r.height)}`,
            rotate: document.body.classList.contains('landscape-phone'),
            backdrop: getComputedStyle(document.getElementById('backdrop')).display !== 'none',
            fonts: [...document.fonts].filter((x) => x.status === 'loaded').map((x) => `${x.family.replace(/"/g, '')} ${x.weight}`).sort().join(', '),
            cyr: document.fonts.check('700 30px Nunito', 'Ёж') && document.fonts.check('400 30px "Marck Script"', 'Ёж'),
            antialiasGL: g.config.antialiasGL, renderer: g.renderer.type === 2 ? 'webgl' : 'canvas',
          };
        }));
        if (errors.length) { failed++; console.error(`✗ ${name} ${scene}: ${errors.join(' | ')}`); }
      } catch (e) {
        failed++;
        console.error(`✗ ${name} ${scene}: ${String(e).split('\n')[0]} ${errors.join(' | ')}`);
      }
      await page.close();
    }
    summary.push(info);
    // contact sheet
    if (shots.length) {
      const page = await ctx.newPage();
      const imgs = shots.map(([s, f]) => `<figure><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><figcaption>${s}</figcaption></figure>`).join('');
      const landscape = dev.viewport.width > dev.viewport.height;
      await page.setViewportSize({ width: landscape ? 1800 : 2000, height: 1000 });
      await page.setContent(`<style>body{margin:0;background:#888;font:14px sans-serif;display:flex;flex-wrap:wrap;gap:6px;padding:6px}
        figure{margin:0}img{height:${landscape ? 300 : 640}px;display:block;outline:1px solid #000}figcaption{color:#fff}</style>
        <h3 style="width:100%;margin:0;color:#fff">${name} ${info.viewport} — H ${info.H}</h3>${imgs}`);
      await page.screenshot({ path: `${out}/${name.replace(/\W+/g, '_')}.png`, fullPage: true });
      await page.close();
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.table(summary.map(({ fonts, ...r }) => r));
console.log('fonts loaded (first device):', summary[0]?.fonts);
for (const n of pick) console.log(`${out}/${n.replace(/\W+/g, '_')}.png`);
process.exit(failed ? 1 : 0);
