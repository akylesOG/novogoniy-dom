#!/usr/bin/env node
/**
 * Renders the PWA icons from an original SVG (decorated little fir with a warm glowing star on a
 * night-teal → purple sky with a hint of aurora and snow). Run: node scripts/icons.mjs
 * Outputs public/icons/icon-192.png, icon-512.png, apple-touch-icon.png (180×180, opaque).
 * Content stays inside the central ~78 % so the 512 icon also works as a maskable icon.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2a1f5c"/>
      <stop offset="0.55" stop-color="#2b4a72"/>
      <stop offset="1" stop-color="#2d6f7a"/>
    </linearGradient>
    <linearGradient id="aur" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#60f6c4" stop-opacity="0.75"/>
      <stop offset="0.45" stop-color="#8a7cff" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#b070ff" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffe7a3" stop-opacity="0.95"/>
      <stop offset="0.35" stop-color="#ffc76b" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#ffc76b" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="flake" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <!-- aurora curtain -->
  <path d="M-20 210 C 90 150, 170 250, 270 190 S 450 150, 540 200 L 540 40 C 430 20, 330 90, 250 60 S 60 50, -20 90 Z"
        fill="url(#aur)" filter="url(#soft)" opacity="0.85"/>
  <!-- tiny stars -->
  <g fill="#fff">
    <circle cx="96" cy="120" r="2.4" opacity="0.8"/><circle cx="410" cy="96" r="2.2" opacity="0.7"/>
    <circle cx="150" cy="70" r="1.6" opacity="0.6"/><circle cx="360" cy="150" r="1.8" opacity="0.6"/>
    <circle cx="440" cy="250" r="1.6" opacity="0.5"/><circle cx="70" cy="230" r="1.8" opacity="0.5"/>
  </g>
  <!-- distant hills -->
  <path d="M0 380 C 80 340, 160 356, 240 344 S 420 330, 512 360 L 512 512 L 0 512 Z" fill="#3f8a8f" opacity="0.7"/>
  <!-- snow ground -->
  <path d="M0 420 C 120 396, 200 404, 256 402 S 410 398, 512 416 L 512 512 L 0 512 Z" fill="#cfe0ef"/>
  <path d="M0 448 C 140 432, 380 432, 512 450 L 512 512 L 0 512 Z" fill="#b9cde2"/>
  <!-- star glow -->
  <circle cx="256" cy="128" r="92" fill="url(#glow)"/>
  <!-- fir tree -->
  <rect x="244" y="380" width="24" height="34" rx="6" fill="#6b4630"/>
  <g fill="#2f6b4f">
    <path d="M256 140 L318 238 Q 300 236 290 232 L 340 300 Q 316 300 302 294 L 366 382 Q 256 404 146 382 L 210 294 Q 196 300 172 300 L 222 232 Q 212 236 194 238 Z"/>
  </g>
  <g fill="#4f8f5f">
    <path d="M256 140 L318 238 Q 300 236 290 232 L 340 300 Q 316 300 302 294 L 366 382 Q 320 392 276 394 L 256 160 Z" opacity="0.55"/>
  </g>
  <!-- snow on branches -->
  <g fill="#eef5fb">
    <path d="M196 236 Q 230 246 256 236 Q 282 246 316 236 Q 300 248 256 250 Q 212 248 196 236 Z" opacity="0.9"/>
    <path d="M176 298 Q 216 312 256 300 Q 296 312 336 298 Q 312 316 256 318 Q 200 316 176 298 Z" opacity="0.9"/>
  </g>
  <!-- garland -->
  <path d="M206 262 Q 256 290 312 258" stroke="#f2c14e" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.9"/>
  <path d="M184 336 Q 256 372 336 332" stroke="#f2c14e" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.9"/>
  <!-- ornaments -->
  <circle cx="232" cy="218" r="9" fill="#d8434e"/><circle cx="229" cy="215" r="3" fill="#fff" opacity="0.6"/>
  <circle cx="284" cy="276" r="10" fill="#f28c28"/><circle cx="281" cy="273" r="3" fill="#fff" opacity="0.6"/>
  <circle cx="222" cy="286" r="9" fill="#4fb0d8"/><circle cx="219" cy="283" r="3" fill="#fff" opacity="0.6"/>
  <circle cx="300" cy="352" r="11" fill="#d8434e"/><circle cx="296" cy="348" r="3.5" fill="#fff" opacity="0.6"/>
  <circle cx="206" cy="356" r="10" fill="#f2c14e"/><circle cx="203" cy="352" r="3" fill="#fff" opacity="0.6"/>
  <circle cx="256" cy="330" r="9" fill="#9c6bd8"/><circle cx="253" cy="327" r="3" fill="#fff" opacity="0.6"/>
  <!-- star -->
  <path d="M256 92 L266 116 L292 118 L272 134 L279 160 L256 146 L233 160 L240 134 L220 118 L246 116 Z"
        fill="#f2c14e" stroke="#ffe08a" stroke-width="5" stroke-linejoin="round"/>
  <!-- soft snowflakes -->
  <g fill="#fff" filter="url(#flake)">
    <circle cx="110" cy="300" r="7" opacity="0.55"/><circle cx="400" cy="200" r="8" opacity="0.5"/>
    <circle cx="420" cy="330" r="5" opacity="0.6"/><circle cx="130" cy="180" r="5" opacity="0.5"/>
    <circle cx="370" cy="400" r="6" opacity="0.45"/>
  </g>
</svg>`;

const outDir = resolve('public/icons');
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#1b2440">
      <div style="width:${size}px;height:${size}px">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</div></body></html>`);
    const file = `${outDir}/${name}`;
    await page.screenshot({ path: file, omitBackground: false, clip: { x: 0, y: 0, width: size, height: size } });
    await page.close();
    console.log(file);
  }
} finally {
  await browser.close();
}
