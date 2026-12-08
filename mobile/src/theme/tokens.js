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

export const colors = {
  dark: {
    bg: '#000000', // true black (Nheil, 2026-12-02); Iron stays the brand / icon colour
    surface: '#15171B',
    surfaceAlt: '#1D2025',
    border: brand.graphite,
    text: brand.chalk,
    textMuted: '#A3AAB4',
    hint: '#868D97', // placeholder hints (last / suggested weight), dimmer than typed text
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
  },
  light: {
    bg: brand.chalk,
    surface: '#F3F4F6',
    surfaceAlt: '#E8EAED',
    border: '#D3D6DB',
    text: brand.iron,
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
  },
};

export const fonts = {
  regular: 'Barlow_400Regular',
  semibold: 'Barlow_600SemiBold',
  bold: 'Barlow_700Bold',
  condLight: 'BarlowCondensed_300Light',
  condSemibold: 'BarlowCondensed_600SemiBold',
  condBold: 'BarlowCondensed_700Bold',
};

// Fallback weights when custom fonts are not loaded (tests, font load failure).
const fallbackWeight = {
  [fonts.regular]: '400',
  [fonts.semibold]: '600',
  [fonts.bold]: '700',
  [fonts.condLight]: '300',
  [fonts.condSemibold]: '700',
  [fonts.condBold]: '800',
};

// Text variants. Sizes in dp; body 16 so nothing reads small on a 390 px phone.
const typeScale = {
  display: { font: fonts.condBold, size: 40, line: 44, track: 1 },
  title: { font: fonts.condBold, size: 28, line: 32 },
  heading: { font: fonts.condSemibold, size: 22, line: 26 },
  body: { font: fonts.regular, size: 16, line: 22 },
  bodyStrong: { font: fonts.semibold, size: 16, line: 22 },
  label: { font: fonts.semibold, size: 13, line: 18, track: 1, upper: true },
  caption: { font: fonts.regular, size: 14, line: 20 },
  number: { font: fonts.condBold, size: 32, line: 36 },
  // Open-style variants (2026-12-02): big light titles, small spaced capitals.
  hero: { font: fonts.regular, size: 44, line: 48, track: -1 },
  name: { font: fonts.regular, size: 22, line: 26 },
  eyebrow: { font: fonts.semibold, size: 13, line: 18, track: 1.6, upper: true }, // 13 is the app's minimum
  stat: { font: fonts.regular, size: 24, line: 28 },
  field: { font: fonts.regular, size: 20, line: 24 },
  // History numbers (2026-12-07): big light condensed figures (34 / 22).
  big: { font: fonts.condLight, size: 34, line: 38 },
  figure: { font: fonts.condLight, size: 22, line: 26 },
  fieldStrong: { font: fonts.semibold, size: 20, line: 24 },
};

export function typography(variant, fontsLoaded) {
  const t = typeScale[variant] || typeScale.body;
  return {
    fontSize: t.size,
    lineHeight: t.line,
    ...(t.track ? { letterSpacing: t.track } : null),
    ...(t.upper ? { textTransform: 'uppercase' } : null),
    ...(fontsLoaded ? { fontFamily: t.font } : { fontWeight: fallbackWeight[t.font] }),
  };
}

export const textVariants = Object.keys(typeScale);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 10, card: 14, sheet: 20, pill: 999 };

// Minimum tap target (CLAUDE.md rule 4).
export const TAP = 44;

export function makeTheme(scheme, fontsLoaded = false) {
  const mode = scheme === 'light' ? 'light' : 'dark';
  return {
    mode,
    colors: colors[mode],
    plates,
    space,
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
