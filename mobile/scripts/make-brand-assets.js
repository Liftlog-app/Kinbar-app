// Renders the Kinbar feather into the app icon, Android adaptive icon layers, splash
// images, notification icon, favicon and assets/kinbar-mark.svg.
//
// The look is "Soft depth" (Nheil 2026-12-29): the feather fades from white to silver on a
// charcoal backdrop, with a soft shadow. The splash sits on the app's pure black, so it has
// no backdrop or shadow. Android tints the monochrome and notification icons itself, so
// those are flat white. Inside the app use `Feather` in src/components/Bento.js.
//
// The PNGs in assets/ are committed, so this only needs to run when the mark changes:
//   cd mobile && node scripts/make-brand-assets.js
// Needs Playwright with Chromium on the machine running it.
const fs = require('fs');
const path = require('path');

// Same path as `Feather` in Bento.js: a 100 box, tilted 15°.
const FEATHER = 'M36.2 3 C51 10.5 68.5 26 72 41 L46.5 50.6 L70.5 56.2 C67.4 65.6 61.5 71.6 55.2 75.2 L49.8 74.4 L53 78.6 C48.2 82.8 43.4 85.4 39.2 86.8 C38.5 90.4 37.3 94 35.5 98 L33.8 98 C34.3 86 34.6 44 36.2 3 Z';

const DEFS = `<defs>
<radialGradient id="back" gradientUnits="userSpaceOnUse" cx="50" cy="40" r="75"><stop offset="0" stop-color="#34363A"/><stop offset="1" stop-color="#0A0A0B"/></radialGradient>
<linearGradient id="silver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#B9BCC2"/></linearGradient>
<filter id="soft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
</defs>`;

// Android crops an adaptive icon's 108 dp layers to the middle 72 dp (at most), so its
// layers draw the same 100 box with a quarter of the box extra on every side.
const FULL = [0, 0, 100, 100];
const ADAPTIVE = [-25, -25, 150, 150];

const feather = (fill, scale) => `<g transform="translate(50 50) scale(${scale}) translate(-51.5 -49.5) rotate(15 52 50)"><path d="${FEATHER}" fill="${fill}"/></g>`;

function svg({ size = 1024, box = FULL, back, fill, shadow, scale = 0.68 }) {
  const [x, y, w, h] = box;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${size}" height="${size}">
${DEFS}
${back ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#back)"/>\n` : ''}${shadow ? `<g transform="translate(2.5 4)" filter="url(#soft)" opacity="0.75">${feather('#000000', scale)}</g>\n` : ''}${fill ? feather(fill, scale) : ''}
</svg>
`;
}

const SILVER = 'url(#silver)';
const ASSETS = [
  { file: 'icon.png', back: true, shadow: true, fill: SILVER },
  { file: 'android-icon-background.png', box: ADAPTIVE, back: true },
  { file: 'android-icon-foreground.png', box: ADAPTIVE, shadow: true, fill: SILVER },
  { file: 'android-icon-monochrome.png', box: ADAPTIVE, fill: '#FFFFFF' },
  { file: 'splash-icon.png', fill: SILVER, scale: 0.62 }, // Android 12+ crops it to a circle
  { file: 'splash-icon-light.png', fill: '#0A0A0B', scale: 0.62 }, // on light, inside the app only
  { file: 'notification-icon.png', size: 96, fill: '#FFFFFF', scale: 0.9 },
  { file: 'favicon.png', size: 48, back: true, fill: '#FFFFFF', scale: 0.9 },
];

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const out = path.join(__dirname, '..', 'assets');
  for (const a of ASSETS) {
    const size = a.size || 1024;
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg(a).replace('<svg ', '<svg style="display:block" ')}</body></html>`);
    await page.locator('svg').screenshot({ path: path.join(out, a.file), omitBackground: true });
    console.log('wrote', a.file);
  }
  fs.writeFileSync(path.join(out, 'kinbar-mark.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${feather('#FFFFFF', 1)}</svg>\n`);
  await browser.close();
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { svg, ASSETS };
