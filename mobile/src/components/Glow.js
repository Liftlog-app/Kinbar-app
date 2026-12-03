import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

let n = 0;
const useId = () => React.useMemo(() => `glow${++n}`, []);

// Soft colour field (Open-style glow): a radial gradient from `color` at the centre,
// fading out by `fade`. Drawn with SVG so it shows on Android, iPhone and the web alike
// (CSS radial-gradient backgrounds don't render everywhere). Fills its parent.
// inner / mid: opacity at the centre and at `midAt`; cy: vertical centre (0..1).
// Memoised: it only redraws when its own props change, never on a parent's re-render.
export const Glow = React.memo(function Glow({ color, inner = 0.5, mid = 0.16, midAt = 0.45, fade = 0.72, cy = 0.5, testID }) {
  const id = useId();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={testID || 'glow'} data-color={color}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy={`${cy * 100}%`} rx="50%" ry="50%" fx="50%" fy={`${cy * 100}%`}>
            <Stop offset="0" stopColor={color} stopOpacity={inner} />
            <Stop offset={String(midAt)} stopColor={color} stopOpacity={mid} />
            <Stop offset={String(fade)} stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
});

// Corner bloom (Nheil, 2026-12-03): `color` lights the screen from its top-right corner.
// Drawn only over the visible part of the screen (at most `height` tall), with the
// gradient centred on the corner in screen pixels, so the bitmap stays phone-sized
// instead of a huge off-screen square. Memoised like Glow.
export const CornerBloom = React.memo(function CornerBloom({ color, inner = 0.72, mid = 0.18, midAt = 0.45, radius = 560, height = 720, testID }) {
  const id = useId();
  const { width } = useWindowDimensions();
  const h = Math.min(height, radius);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: h }} testID={testID}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="glow" data-color={color}>
        <Svg width={width} height={h}>
          <Defs>
            <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={width} cy={0} r={radius} fx={width} fy={0}>
              <Stop offset="0" stopColor={color} stopOpacity={inner} />
              <Stop offset={String(midAt)} stopColor={color} stopOpacity={mid} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={width} height={h} fill={`url(#${id})`} />
        </Svg>
      </View>
    </View>
  );
});
