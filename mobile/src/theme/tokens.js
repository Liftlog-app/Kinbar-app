// Kinbar design tokens (brand sheet: Iron #0B0C0E, Chalk #FFFFFF, Graphite #2B2F36,
// chrome logo #FFFFFF→#7C838D, Barlow / Barlow Condensed). Dark first, then light.
// Every text colour here must pass WCAG AA (4.5:1) on bg, surface and surfaceAlt;
// tests/theme.test.js checks it.

export const brand = {
  iron: '#0B0C0E',
  chalk: '#FFFFFF',
  graphite: '#2B2F36',
  chromeTop: '#FFFFFF',
  chromeBottom: '#7C838D',
};

// Plate colours from the current app, used to tag Push / Pull / Legs days.
export const plates = {
  push: '#d8342c',
  pull: '#2a63d4',
  legs: '#e0a800',
};

// Launch look (Nheil, 2026-12-09): pure black, dark only, Volt lime as the ONE accent
// (main button, done sets, new best, Up next, active tab, rest). No plate/day colours,
// no bloom. Data colours only: gains green, drops red.
export const DARK_ONLY = true;
export const volt = '#C6F432';
// No designated colours for program days (Nheil, 2026-12-09): every day, block and
// preset that used to carry a plate colour gets this one neutral chalk instead. The saved
// day colour (program.days[].c) stays in the data for the HTML app; Kinbar ignores it.
export const DAY_INK = '#F2F2EE';

export const colors = {
  dark: {
    // Bento look (Nheil, 2026-12-18/19): rounded dark grey cards on pure black.
    bg: '#000000',
    surface: '#141414', // bento card
    surfaceAlt: '#1F1F1F', // pills, chips, keys inside a card
    border: '#262626', // tracks, dividers, empty pills
    text: '#F2F2EE',
    textSoft: '#CFCFCA', // chip text, secondary lines
    textMuted: '#8A8A85', // small caps labels, units
    hint: '#8A8A85', // placeholder hints (last / suggested weight)
    primary: brand.chalk, // main action: chalk on iron
    onPrimary: brand.iron,
    secondary: brand.graphite,
    onSecondary: brand.chalk,
    danger: '#FF6B66',
    ok: '#5BD68A', // ghost race: beat last time
    warn: '#F2B33D', // readiness lowered targets, pain notes (S8)
    onDanger: brand.iron,
    focus: '#8FB4FF',
    overlay: 'rgba(0,0,0,0.6)',
    chrome: [brand.chromeTop, brand.chromeBottom],
    // Launch look tokens (shared by every tab that moves to the launch look).
    accent: volt, // fills: main pill, done-set tick, NEW BEST
    onAccent: '#0B1200', // text / icons on a lime fill
    accentText: volt, // lime text and thin lines (dark only; ink in light)
    accentSoft: 'rgba(198,244,50,0.10)', // done-set chip, reward card fill
    accentLine: 'rgba(198,244,50,0.40)', // done-set chip, reward card border
    line: 'rgba(255,255,255,0.16)', // outline circles and pills
    lineSoft: 'rgba(255,255,255,0.08)', // segmented control border, track
    fill: 'rgba(255,255,255,0.06)', // quiet fills (segmented bg, selected row)
    fillOn: 'rgba(255,255,255,0.12)', // selected segment
    sheet: '#141414', // sheets
    tabBar: '#1A1A1A', // solid tab pill (no live blur on Android)
    gain: '#3ECF6E',
    drop: '#FF4D4D',
  },
  light: {
    bg: brand.chalk,
    surface: '#F3F4F6',
    surfaceAlt: '#E8EAED',
    border: '#D3D6DB',
    text: brand.iron,
    textSoft: '#3A3F46',
    textMuted: '#555C66',
    hint: '#62686F',
    primary: brand.iron,
    onPrimary: brand.chalk,
    secondary: '#E8EAED',
    onSecondary: brand.iron,
    danger: '#C4231C',
    ok: '#1E7D45',
    warn: '#8A5A00',
    onDanger: brand.chalk,
    focus: '#2A63D4',
    overlay: 'rgba(11,12,14,0.45)',
    chrome: [brand.chromeBottom, brand.graphite],
    // Light mode is after launch. Lime stays a FILL only, with ink content (light lime rule).
    accent: volt,
    onAccent: brand.iron,
    accentText: brand.iron,
    accentSoft: 'rgba(198,244,50,0.22)',
    accentLine: 'rgba(11,12,14,0.35)',
    line: 'rgba(0,0,0,0.16)',
    lineSoft: 'rgba(0,0,0,0.08)',
    fill: 'rgba(0,0,0,0.05)',
    fillOn: '#ffffff',
    sheet: '#F3F4F6',
    tabBar: '#F3F4F6',
    gain: '#1E7D45',
    drop: '#C4231C',
  },
};

// Plus Jakarta Sans only (Nheil, 2026-12-19). The old Barlow key names stay so existing
// code keeps working; the "cond" keys now point at the heavy Jakarta weights for numbers.
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
  condLight: 'PlusJakartaSans_700Bold',
  condSemibold: 'PlusJakartaSans_700Bold',
  condBold: 'PlusJakartaSans_800ExtraBold',
};

// Fallback weights when custom fonts are not loaded (tests, font load failure).
const fallbackWeight = {
  [fonts.regular]: '400',
  [fonts.medium]: '500',
  [fonts.semibold]: '600',
  [fonts.bold]: '700',
  [fonts.extrabold]: '800',
};

// Type scale (Nheil, locked 2026-12-19): only 12 / 14 / 16 / 20 / 28 / 40 px.
// 40 = big numbers only, page titles 28. Big text gets -0.03em tracking; every
// variant uses tabular digits so numbers line up.
export const TYPE_SIZES = [12, 14, 16, 20, 28, 40];
const typeScale = {
  display: { font: fonts.extrabold, size: 40, line: 44, track: -1.2 },
  title: { font: fonts.extrabold, size: 28, line: 32, track: -0.8 },
  heading: { font: fonts.bold, size: 20, line: 24, track: -0.4 },
  body: { font: fonts.medium, size: 16, line: 22 },
  bodyStrong: { font: fonts.semibold, size: 16, line: 22 },
  label: { font: fonts.semibold, size: 12, line: 16, track: 1, upper: true },
  caption: { font: fonts.medium, size: 14, line: 20 },
  number: { font: fonts.extrabold, size: 28, line: 32, track: -0.8 },
  hero: { font: fonts.extrabold, size: 28, line: 32, track: -0.8 }, // page titles
  name: { font: fonts.bold, size: 20, line: 24, track: -0.4 },
  eyebrow: { font: fonts.semibold, size: 12, line: 16, track: 1, upper: true }, // small spaced caps
  stat: { font: fonts.bold, size: 20, line: 24, track: -0.4 },
  field: { font: fonts.medium, size: 20, line: 24 }, // hint weight (dim), typed = fieldStrong
  big: { font: fonts.extrabold, size: 40, line: 44, track: -1.2 }, // big numbers
  figure: { font: fonts.bold, size: 20, line: 24, track: -0.4 },
  fieldStrong: { font: fonts.semibold, size: 20, line: 24 },
  unit: { font: fonts.semibold, size: 12, line: 16 }, // small unit after a number
};

export function typography(variant, fontsLoaded) {
  const t = typeScale[variant] || typeScale.body;
  return {
    fontSize: t.size,
    lineHeight: t.line,
    ...(t.track ? { letterSpacing: t.track } : null),
    ...(t.upper ? { textTransform: 'uppercase' } : null),
    fontVariant: ['tabular-nums'],
    ...(fontsLoaded ? { fontFamily: t.font } : { fontWeight: fallbackWeight[t.font] }),
  };
}

export const textVariants = Object.keys(typeScale);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
// 8-pt grid (Nheil, 2026-12-19): only 4/8/12/16/24/32. 16 inside cards, 12 between
// cards, 24 at screen edges.
export const layout = { inCard: 16, between: 12, edge: 24 };
export const radius = { sm: 8, md: 16, card: 24, sheet: 24, pill: 999 };

// Minimum tap target (CLAUDE.md rule 4).
export const TAP = 44;

export function makeTheme(scheme, fontsLoaded = false) {
  const mode = scheme === 'light' ? 'light' : 'dark';
  return {
    mode,
    colors: colors[mode],
    plates,
    space,
    layout,
    radius,
    tap: TAP,
    fontsLoaded,
    type: (variant) => typography(variant, fontsLoaded),
  };
}

// Text colour that reads on a filled plate colour: Iron on light fills (Legs yellow),
// Chalk on dark ones (Push red, Pull blue).
export function inkOn(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return brand.chalk;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? brand.iron : brand.chalk;
}
