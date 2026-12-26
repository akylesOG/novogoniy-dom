import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

/**
 * @fontsource CSS ships @font-face rules for every subset (greek, vietnamese, latin-ext, cyrillic-ext …) with a
 * woff2 + woff source each. Our copy is Russian + English only, and every browser we target reads woff2.
 * Keep only the cyrillic + latin faces and drop the woff fallback → fewer emitted files, smaller precache.
 * (Characters outside those ranges fall back to the next font in the stack, exactly as before.)
 */
const KEEP_SUBSETS = /-(cyrillic|latin)-\d{3}-/;
function fontSubsets(): Plugin {
  return {
    name: 'font-subsets',
    enforce: 'pre',
    transform(code, id) {
      if (!/@fontsource[\\/].+\.css$/.test(id)) return null;
      const blocks = code.split(/(?=\/\* [\w-]+ \*\/)/);
      const kept = blocks.filter((b) => !/^\/\* /.test(b) || KEEP_SUBSETS.test(b.slice(0, b.indexOf('*/'))));
      return { code: kept.join('').replace(/,\s*url\([^)]+\.woff\)\s*format\('woff'\)/g, ''), map: null };
    },
  };
}

/**
 * Production only: build Phaser from its own source entry without the physics engines (Arcade + Matter; the game
 * uses neither — sled/sparklers run their own tiny integrators). Saves ~290 KB minified / ~70 KB gzip of parse work.
 * The dev server keeps the prebuilt bundle (fast, untouched).
 */
const PHASER_ENTRY = fileURLToPath(new URL('./node_modules/phaser/src/phaser-no-physics.js', import.meta.url));
function phaserLite(): Plugin {
  return {
    name: 'phaser-lite',
    apply: 'build',
    enforce: 'pre',
    config: () => ({
      resolve: { alias: [{ find: /^phaser$/, replacement: PHASER_ENTRY }] },
      // Same flags as Phaser's own dist build.
      define: { 'typeof CANVAS_RENDERER': 'true', 'typeof WEBGL_RENDERER': 'true', 'typeof WEBGL_DEBUG': 'false', 'typeof FEATURE_SOUND': 'true' },
    }),
    transform(code, id) {
      // The source entries assign `global.Phaser` (webpack provides `global`); browsers only have globalThis.
      if (id.includes('node_modules/phaser/src/phaser-')) return { code: code.replace(/\bglobal\.Phaser\b/g, 'globalThis.Phaser'), map: null };
      return null;
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // Phaser's loader can't read non-base64 data: URIs → never inline assets (SVGs would break).
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        // Phaser in its own long-lived chunk: a game-code deploy doesn't re-download the engine.
        // One file per chore: an update interrupted on a weak connection goes on from the files it already has
        // (a single 4 MB file started over every time, so some phones stayed on an old version).
        codeSplitting: {
          groups: [
            { name: 'phaser', test: /node_modules[\\/]phaser[\\/]/ },
            { name: (id: string) => { const m = /src[\\/]chores[\\/](\w+)[\\/]/.exec(id); return m ? `game-${m[1]}` : null; }, includeDependenciesRecursively: false },
          ],
        },
        // chores ↔ registry import each other: keep the modules' own order across the files.
        strictExecutionOrder: true,
      },
    },
  },
  plugins: [
    fontSubsets(),
    phaserLite(),
    VitePWA({
      // 'prompt' = a new service worker WAITS instead of taking over a running game; src/pwa.ts applies it at a
      // safe moment (title screen, or while the app is in the background) → never a mix of old page + new assets.
      registerType: 'prompt',
      injectRegister: null, // registered manually in src/pwa.ts (skipped in dev / debug)
      includeAssets: ['icons/*.png'],
      manifest: {
        id: './',
        name: 'Новогодний уют',
        short_name: 'Новый год',
        description: 'Cozy New Year chores',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1b2440',
        theme_color: '#1b2440',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
        ],
      },
      workbox: {
        // woff2 only (the woff fallbacks are stripped above). Everything the game ever fetches is precached.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
} as any);
