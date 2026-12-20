import { colors, makeTheme, typography, textVariants, TAP, brand, fonts } from '../src/theme/tokens';

// WCAG relative luminance and contrast ratio.
function lum(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe('theme tokens', () => {
  test('brand colours match the brand sheet', () => {
    expect(brand.iron).toBe('#0B0C0E');
    expect(brand.chalk).toBe('#FFFFFF');
    expect(brand.graphite).toBe('#2B2F36');
    expect(colors.dark.bg).toBe('#000000'); // true black (Nheil, 2026-12-02)
    expect(colors.light.bg).toBe(brand.chalk);
  });

  for (const mode of ['dark', 'light']) {
    const c = colors[mode];
    test(`${mode}: text colours pass WCAG AA (4.5:1) on every background`, () => {
      for (const bg of [c.bg, c.surface, c.surfaceAlt]) {
        for (const fg of [c.text, c.textMuted, c.hint]) {
          const r = contrast(fg, bg);
          if (r < 4.5) throw new Error(`${mode} ${fg} on ${bg} is ${r.toFixed(2)}:1`);
        }
      }
    });
    test(`${mode}: button label colours pass AA on their fills`, () => {
      expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.onSecondary, c.secondary)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.onDanger, c.danger)).toBeGreaterThanOrEqual(4.5);
    });
    test(`${mode}: danger text is readable on the background`, () => {
      expect(contrast(c.danger, c.bg)).toBeGreaterThanOrEqual(4.5);
    });
  }

  test('makeTheme defaults to dark and keeps 44 px taps', () => {
    expect(makeTheme(undefined).mode).toBe('dark');
    expect(makeTheme('light').mode).toBe('light');
    expect(makeTheme('dark').tap).toBe(44);
    expect(TAP).toBeGreaterThanOrEqual(44);
  });

  test('typography uses Plus Jakarta Sans when loaded, system weights otherwise', () => {
    for (const v of textVariants) {
      const on = typography(v, true);
      const off = typography(v, false);
      expect(Object.values(fonts)).toContain(on.fontFamily);
      expect(off.fontFamily).toBeUndefined();
      expect(off.fontWeight).toBeDefined();
      expect([12, 14, 16, 20, 28, 40]).toContain(on.fontSize); // locked type scale
    }
    expect(typography('body', true).fontSize).toBe(16);
  });
});
