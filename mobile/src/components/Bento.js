import React from 'react';
import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useTheme } from '../theme';
import { Text } from './Text';

// Bento building blocks (Nheil, 2026-12-19 alignment rules): small spaced caps label
// above the number, numbers hard left in cards, small unit after the number, gains
// green / drops red / no change grey (never lime for gains).

// Small spaced caps label ("EST. TOTAL", "TODAY · WEEK 6").
export function Cap({ children, style, tone, testID }) {
  const t = useTheme();
  return <Text variant="eyebrow" testID={testID} style={[{ color: tone || t.colors.textMuted }, style]}>{children}</Text>;
}

// Grey rounded pill ("● 11 wk to meet", "Running").
export function Pill({ children, dot, style, testID }) {
  const t = useTheme();
  return (
    <View testID={testID} style={[{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.colors.surfaceAlt, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, alignSelf: 'flex-start' }, style]}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} /> : null}
      <Text variant="label" style={{ color: t.colors.textSoft, textTransform: 'none', letterSpacing: 0 }}>{children}</Text>
    </View>
  );
}

// Colour for a change: green up, red down, grey none.
export function deltaColor(t, d) {
  const n = typeof d === 'number' ? d : parseFloat(String(d || '').replace(/[^0-9.+-]/g, ''));
  if (!n) return t.colors.textMuted;
  return n > 0 ? t.colors.gain : t.colors.drop;
}

// Signed change text ("+2.5", "−1", "+0").
export function fmtDelta(d, unit = '') {
  if (d == null || Number.isNaN(d)) return '';
  const r = Math.round(d * 10) / 10;
  const s = r > 0 ? `+${r}` : r < 0 ? `−${Math.abs(r)}` : '+0';
  return unit ? `${s} ${unit}` : s;
}

// A number with a small unit after it and an optional coloured change.
// size: big (40) | number (28) | stat (20).
export function Num({ value, unit, tone, delta, deltaText, size = 'big', style, testID }) {
  const t = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }, style]}>
      <Text variant={size} testID={testID} style={tone ? { color: tone } : null}>{value}</Text>
      {unit ? <Text variant="unit" style={{ color: t.colors.textMuted, marginLeft: 4 }}>{unit}</Text> : null}
      {delta != null || deltaText ? (
        <Text variant="unit" style={{ color: deltaColor(t, delta), marginLeft: 8 }}>{deltaText || fmtDelta(delta)}</Text>
      ) : null}
    </View>
  );
}

// Label above a number: the bento stat block.
export function Stat({ label, value, unit, delta, deltaText, size = 'big', style, testID }) {
  return (
    <View style={style}>
      <Cap>{label}</Cap>
      <Num value={value} unit={unit} delta={delta} deltaText={deltaText} size={size} style={{ marginTop: size === 'big' ? 12 : 4 }} testID={testID} />
    </View>
  );
}

// Thin progress track (readiness bars, block progress). value 0..1.
export function Track({ value = 0, color, height = 6, style }) {
  const t = useTheme();
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: t.colors.border, overflow: 'hidden' }, style]}>
      <View style={{ width: `${v * 100}%`, height: '100%', borderRadius: height, backgroundColor: color || t.colors.text }} />
    </View>
  );
}

// The Kinbar feather mark (logo-hidden-k/shapes/kinbar-feather-final.svg).
export function Feather({ size = 16, color }) {
  const t = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <G transform="rotate(15 52 50)">
        <Path d="M36.2 3 C51 10.5 68.5 26 72 41 L46.5 50.6 L70.5 56.2 C67.4 65.6 61.5 71.6 55.2 75.2 L49.8 74.4 L53 78.6 C48.2 82.8 43.4 85.4 39.2 86.8 C38.5 90.4 37.3 94 35.5 98 L33.8 98 C34.3 86 34.6 44 36.2 3 Z" fill={color || t.colors.text} />
      </G>
    </Svg>
  );
}
