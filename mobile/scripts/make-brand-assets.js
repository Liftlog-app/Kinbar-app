// Renders the Kinbar "Progress bar" mark (brand sheet, chrome #FFFFFF→#7C838D)
// into the app icon, Android adaptive icon layers, splash images and favicon.
// The PNGs in assets/ are committed, so this only needs to run when the mark changes:
//   cd mobile && node scripts/make-brand-assets.js
// Needs Playwright with Chromium (npx playwright install chromium) on the machine running it.
const fs = require('fs');
const path = require('path');

const IRON = '#0B0C0E';

// Mark geometry from the brand sheet (1024 box). Visual centre is (512, 527).
function mark(fill, scale) {
  const f = fill === 'chrome' ? 'url(#chrome)' : fill;
  return `<g transform="translate(512 512) scale(${scale}) translate(-512 -527)">
<polyline points="342,470 512,316 682,470" fill="none" stroke="${f}" stroke-width="84" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="150" y="604" width="724" height="52" rx="26" fill="${f}"/>
<rect x="196" y="480" width="76" height="300" rx="24" fill="${f}"/>
<rect x="752" y="480" width="76" height="300" rx="24" fill="${f}"/>
<rect x="132" y="540" width="48" height="180" rx="18" fill="${f}"/>
<rect x="844" y="540" width="48" height="180" rx="18" fill="${f}"/>
</g>`;
}

function svg({ bg, fill, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs><linearGradient id="chrome" gradientUnits="userSpaceOnUse" x1="512" y1="274" x2="512" y2="780">
<stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#7C838D"/></linearGradient></defs>
${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}
${mark(fill, scale)}
</svg>`;
}

// Android 12+ splash icons are cropped to a centre circle the same way, so splash uses 0.62.
// Android adaptive icons crop to the inner 66% circle: the mark (760×506 at scale 1,
// diagonal ~913) at 0.6 has a ~548 px diagonal, inside the 676 px safe circle.
const ASSETS = [
  { file: 'icon.png', size: 1024, bg: IRON, fill: 'chrome', scale: 0.82 }, // brand sheet app icon
  { file: 'android-icon-foreground.png', size: 1024, fill: 'chrome', scale: 0.6 },
  { file: 'android-icon-monochrome.png', size: 1024, fill: '#FFFFFF', scale: 0.6 },
  { file: 'splash-icon.png', size: 1024, fill: 'chrome', scale: 0.62 }, // on Iron (dark)
  { file: 'splash-icon-light.png', size: 1024, fill: IRON, scale: 0.62 }, // flat mark on Chalk (light)
  { file: 'favicon.png', size: 48, bg: IRON, fill: 'chrome', scale: 0.82 },
];

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const out = path.join(__dirname, '..', 'assets');
  for (const a of ASSETS) {
    await page.setViewportSize({ width: a.size, height: a.size });
    const body = svg(a).replace('width="1024" height="1024"', `width="${a.size}" height="${a.size}"`);
    await page.setContent(`<html><body style="margin:0;background:transparent">${body}</body></html>`);
    await page.locator('svg').screenshot({ path: path.join(out, a.file), omitBackground: true });
    console.log('wrote', a.file);
  }
  fs.writeFileSync(path.join(out, 'kinbar-mark.svg'), svg({ fill: 'chrome', scale: 1 }));
  await browser.close();
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { svg, ASSETS };
