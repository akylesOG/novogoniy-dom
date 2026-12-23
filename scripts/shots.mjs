#!/usr/bin/env node
/**
 * Screenshot tool — iPhone-sized portrait shots of scenes at chosen times/languages.
 *
 *   npm run shots -- --scene hub,start --times 12:00,17:00,22:00 --lang ru,en [--date 2026-12-31] [--wait 1500]
 *                    [--engine chromium|webkit] [--out tests/shots] [--params "stars=50&debug=1"] [--safari]
 *
 * Starts its own Vite dev server on a free port, loads ?scene=<key>&time=..&lang=..&reset=1&mute=1,
 * waits until the scene calls markSceneReady(key) (+ --wait ms for animations), saves PNGs:
 *   <out>/<scene>_<HHMM>_<lang>.png  (':' in scene keys becomes '-')
 * Prints the list of files. Exit code 1 if any scene failed to become ready or threw a page error.
 */
import { gpuLaunch } from './lib/browser.mjs';
import { createServer } from 'vite';
import { chromium, webkit, devices } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { settleFades } from './lib/harness.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : 'true']);
    return acc;
  }, []),
);
const scenes = (args.scene ?? 'start,hub').split(',');
const times = (args.times ?? '12:00').split(',');
const langs = (args.lang ?? 'ru').split(',');
const wait = Number(args.wait ?? 1500);
const out = resolve(args.out ?? 'tests/shots');
const engine = args.engine === 'webkit' ? webkit : chromium;
mkdirSync(out, { recursive: true });

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const addr = server.httpServer.address();
const base = `http://127.0.0.1:${addr.port}/`;

const browser = await engine.launch(engine === chromium ? gpuLaunch : {});
// Default = iPhone 15 as a home-screen app (full 393×852, no browser bars). --safari = inside Safari (393×659).
const viewport = args.safari ? { width: 393, height: 659 } : { width: 393, height: 852 };
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 15'];
const ctx = await browser.newContext({ ...iphone, viewport });
let failed = 0;
const files = [];
try {
  for (const scene of scenes) {
    for (const time of times) {
      for (const lang of langs) {
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        const q = new URLSearchParams({ scene, time, lang, reset: '1', mute: '1' });
        if (args.date) q.set('date', args.date);
        const url = `${base}?${q}${args.params ? '&' + args.params : ''}`;
        try {
          await page.goto(url);
          await page.waitForFunction((k) => window.__sceneReady === k, scene, { timeout: 20000 });
          await page.waitForTimeout(wait);
          const file = `${out}/${scene.replace(/:/g, '-')}_${time.replace(':', '')}_${lang}.png`;
          await settleFades(page);
          await page.screenshot({ path: file });
          files.push(file);
          if (errors.length) { failed++; console.error(`✗ ${scene} ${time} ${lang} page errors:\n  ` + errors.join('\n  ')); }
        } catch (e) {
          failed++;
          console.error(`✗ ${scene} ${time} ${lang}: ${e.message.split('\n')[0]}`);
          if (errors.length) console.error('  ' + errors.join('\n  '));
        }
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
files.forEach((f) => console.log(f));
process.exit(failed ? 1 : 0);
