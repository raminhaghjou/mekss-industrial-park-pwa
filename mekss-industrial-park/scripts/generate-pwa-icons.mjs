/**
 * Rasterizes the Karoum mark (public/icons/icon.svg and icon-maskable.svg) into every PNG the PWA,
 * Android/Chrome and iOS ask for. Run from mekss-industrial-park: `node scripts/generate-pwa-icons.mjs`.
 * The SVGs are the source of truth; edit them, then run this script.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';

const iconsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const icon = await readFile(join(iconsDir, 'icon.svg'), 'utf8');
const maskable = await readFile(join(iconsDir, 'icon-maskable.svg'), 'utf8');

// Rounded icon with transparent corners for browsers; full-bleed square where the OS applies its own mask.
const jobs = [
  ...[72, 96, 128, 144, 152, 192, 384, 512].map((size) => ({ svg: icon, size, file: `icon-${size}.png`, transparent: true })),
  { svg: maskable, size: 180, file: 'icon-180.png', transparent: false }, // iOS paints transparent corners black
  { svg: maskable, size: 192, file: 'icon-maskable-192.png', transparent: false },
  { svg: maskable, size: 512, file: 'icon-maskable-512.png', transparent: false },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { svg, size, file, transparent } of jobs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px">${svg}</div></body>`);
  await page.screenshot({ path: join(iconsDir, file), omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
  console.log(`icons/${file}`);
}
await browser.close();
