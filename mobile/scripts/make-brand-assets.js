// Renders the Kinbar "Progress bar" mark into the app icon, Android adaptive icon
// layers, splash images, favicon and assets/kinbar-mark.svg.
//
// The mark is flat: one solid brand colour per asset (Chalk on Iron, Iron on Chalk),
// no gradient. To keep it sharp at every size, the geometry is drawn as polygons with
// tight corners and every horizontal/vertical edge is snapped to whole output pixels
// (symmetrically around the centre, so the mark stays mirror-even).
// Modelled on the simplest top fitness/utility app icons: one colour, few bold parts,
// high contrast, readable as a 16 px favicon.
//
// The PNGs in assets/ are committed, so this only needs to run when the mark changes:
//   cd mobile && node scripts/make-brand-assets.js
// Needs Playwright with Chromium on the machine running it.
const fs = require('fs');
const path = require('path');

const IRON = '#0B0C0E';
const CHALK = '#FFFFFF';

// Mark geometry (1024 box), simplified for legibility at tiny sizes: one plate per side,
// a heavier bar, and a 45° chevron (45° edges render as clean pixel stairs) with a clear
// gap above the plates so the parts never merge at 16–48 px. Visual centre is (512, 500).
const CX = 512;
const CY = 500;
// Chevron: centreline 364,418 → 512,270 → 660,418, 112 wide, mitred apex, square-cut feet.
const CHEVRON = { apex: [512, 270], foot: [660, 418], width: 112 };
// Bar and plates. r is a small corner radius (in 1024 units) that keeps edges crisp.
const RECTS = [
  { x: 132, y: 594, w: 760, h: 76, r: 8 }, // bar
  { x: 196, y: 484, w: 124, h: 296, r: 12 }, // plates
  { x: 704, y: 484, w: 124, h: 296, r: 12 },
];

// Snap a coordinate to whole pixels, rounding away from the centre so both halves match.
function snap(v, c) {
  const d = v - c;
  return c + Math.sign(d) * Math.round(Math.abs(d));
}

const n = (v) => +v.toFixed(2);

// Returns the mark as SVG paths in output pixel space for a canvas of `size` px.
function markPaths(size, scale, fill) {
  const k = (size / 1024) * scale;
  const ox = size / 2;
  const oy = size / 2;
  const X = (x) => ox + (x - CX) * k;
  const Y = (y) => oy + (y - CY) * k;
  const sx = (x) => snap(X(x), ox);
  const sy = (y) => snap(Y(y), oy);

  const rects = RECTS.map(({ x, y, w, h, r }) => {
    const x0 = sx(x);
    const x1 = sx(x + w);
    const y0 = sy(y);
    const y1 = sy(y + h);
    const rr = r * k >= 0.75 ? n(r * k) : 0; // below a pixel, square corners read sharper
    return `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"${rr ? ` rx="${rr}"` : ''} fill="${fill}"/>`;
  });

  // Chevron outline: offset the centreline by half the width, mitre the apex,
  // cut the feet square to the arms. Feet are snapped to the pixel grid.
  const [ax, ay] = CHEVRON.apex;
  const [fx, fy] = CHEVRON.foot;
  const hw = CHEVRON.width / 2;
  const dx = fx - ax;
  const dy = fy - ay;
  const len = Math.hypot(dx, dy);
  const nx = dy / len; // outward normal of the right arm (points up and right)
  const ny = -dx / len;
  const slope = dy / dx;
  const outerApexY = ay + hw * ny - (hw * nx) * slope; // outer edges meet on x = ax
  const innerApexY = ay - hw * ny + (hw * nx) * slope;
  const rOuterFoot = [fx + hw * nx, fy + hw * ny];
  const rInnerFoot = [fx - hw * nx, fy - hw * ny];
  const pts = [
    [ax, outerApexY],
    rOuterFoot,
    rInnerFoot,
    [ax, innerApexY],
    [2 * ax - rInnerFoot[0], rInnerFoot[1]],
    [2 * ax - rOuterFoot[0], rOuterFoot[1]],
  ].map(([x, y]) => `${n(sx(x))},${n(sy(y))}`);
  const chevron = `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;

  return [chevron, ...rects].join('\n');
}

function svg({ size = 1024, bg, fill, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>\n` : ''}${markPaths(size, scale, fill)}
</svg>
`;
}

// Android 12+ splash icons are cropped to a centre circle the same way, so splash uses 0.62.
// Android adaptive icons crop to the inner 66% circle: the mark (760×589 at scale 1,
// diagonal ~962) at 0.6 has a ~577 px diagonal, inside the 676 px safe circle.
const ASSETS = [
  { file: 'icon.png', size: 1024, bg: IRON, fill: CHALK, scale: 0.82 },
  { file: 'android-icon-foreground.png', size: 1024, fill: CHALK, scale: 0.6 }, // on Iron
  { file: 'android-icon-monochrome.png', size: 1024, fill: CHALK, scale: 0.6 },
  { file: 'splash-icon.png', size: 1024, fill: CHALK, scale: 0.62 }, // on Iron (dark)
  { file: 'splash-icon-light.png', size: 1024, fill: IRON, scale: 0.62 }, // on Chalk (light)
  { file: 'favicon.png', size: 48, bg: IRON, fill: CHALK, scale: 0.94 }, // no mask, so fill more of it
];

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const out = path.join(__dirname, '..', 'assets');
  for (const a of ASSETS) {
    await page.setViewportSize({ width: a.size, height: a.size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg(a)}</body></html>`);
    await page.locator('svg').screenshot({ path: path.join(out, a.file), omitBackground: true });
    console.log('wrote', a.file);
  }
  fs.writeFileSync(path.join(out, 'kinbar-mark.svg'), svg({ fill: CHALK, scale: 1 }));
  await browser.close();
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { svg, ASSETS };
